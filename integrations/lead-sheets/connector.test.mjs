import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const endpoint = 'https://script.google.com/macros/s/TestDeployment/exec';
const secret = 'a'.repeat(64);
const lead = { id: 'SS-1234', submittedAt: '2026-12-15T10:00:00.000Z', name: 'Test Lead', email: 'test@example.com', company: 'Demo Business', industry: '', automationSlugs: ['voice-agent'], timeline: 'Within a month', message: '=1+1\nनमस्ते' };

function fixture() {
  const rows = [];
  const props = { LEADS_SHARED_SECRET: secret, LEADS_SPREADSHEET_ID: 'test-sheet' };
  let held = false;
  const lock = { tryLock: () => !held && (held = true), releaseLock: () => { held = false; } };
  const ctx = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] }) },
    LockService: { getScriptLock: () => lock },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: data => ({ setMimeType: () => data }) },
    Sheets: { Spreadsheets: { Values: {
      get: (_id, range) => ({ values: range === 'Leads!A1:L1' ? (rows.length ? [rows[0]] : []) : rows.slice(1).map(r => [r[0]]) }),
      update: ({ values }, id, range, opts) => { assert.equal(id, 'test-sheet'); assert.equal(range, 'Leads!A1:L1'); assert.equal(opts.valueInputOption, 'RAW'); rows[0] = [...values[0]]; },
      append: ({ values }, id, range, opts) => { assert.equal(id, 'test-sheet'); assert.equal(range, 'Leads!A:L'); assert.equal(opts.valueInputOption, 'RAW'); assert.equal(opts.insertDataOption, 'INSERT_ROWS'); rows.push([...values[0]]); },
    } } },
  });
  vm.runInContext(readFileSync(new URL('./Code.gs', import.meta.url), 'utf8'), ctx);
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }));
  return { rows, post, props, lock, ctx, fetchImpl: async (url, request) => {
    assert.equal(url, endpoint);
    assert.equal(request.method, 'POST');
    return Response.json(post(JSON.parse(request.body)));
  } };
}

async function makeConnector(fetchImpl, env = { LEADS_APPS_SCRIPT_URL: endpoint, LEADS_SHARED_SECRET: secret }) {
  const moduleUrl = new URL('./sheets-connector.mjs', import.meta.url);
  try {
    const { createSheetsConnector } = await import(moduleUrl);
    return createSheetsConnector({ env, fetchImpl });
  } catch (err) {
    if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err;
    assert.fail('Server Sheets connector has not been implemented');
  }
}

test('accepted enquiry is saved as one row and spreadsheet input is RAW', async () => {
  const f = fixture();
  const sync = await makeConnector(f.fetchImpl);
  assert.deepEqual(await sync(lead), { id: lead.id, duplicate: false });
  assert.equal(f.rows.length, 2);
  assert.deepEqual(f.rows[1], [lead.id, lead.submittedAt, lead.name, lead.email, lead.company, '', 'voice-agent', lead.timeline, lead.message, 'New', '', '']);
});

test('retry after lost acknowledgement does not add a duplicate or overwrite follow-up status', async () => {
  const f = fixture();
  const first = await makeConnector(async (url, req) => {
    await f.fetchImpl(url, req);
    throw new Error('disconnected');
  });
  await assert.rejects(first(lead), /could not be confirmed/);
  f.rows[1][9] = 'Replied';
  const sync = await makeConnector(f.fetchImpl);
  assert.deepEqual(await sync(lead), { id: lead.id, duplicate: true });
  assert.equal(f.rows.length, 2);
  assert.equal(f.rows[1][9], 'Replied');
});

test('wrong secret cannot write to the sheet', () => {
  const f = fixture();
  assert.deepEqual(f.post({ secret: 'b'.repeat(64), lead }), { ok: false, code: 'UNAUTHORIZED' });
  assert.deepEqual(f.rows, []);
});

test('invalid payload fails without writing rows', async () => {
  const f = fixture();
  const sync = await makeConnector(f.fetchImpl);
  await assert.rejects(sync({ ...lead, email: 'not-an-email' }), /INVALID_LEAD/);
  assert.deepEqual(f.rows, []);
});

test('busy receiver is reported so the caller can retry', async () => {
  const f = fixture();
  f.lock.tryLock();
  const sync = await makeConnector(f.fetchImpl);
  await assert.rejects(sync(lead), /BUSY/);
  assert.deepEqual(f.rows, []);
});

test('unexpected sheet headers are not overwritten', async () => {
  const f = fixture();
  f.rows.push(['Other table']);
  const sync = await makeConnector(f.fetchImpl);
  await assert.rejects(sync(lead), /BAD_HEADERS/);
  assert.deepEqual(f.rows, [['Other table']]);
});

test('Google response redirect is followed without forwarding the request body', async () => {
  const f = fixture();
  const location = 'https://script.googleusercontent.com/macros/echo?user_content_key=demo';
  let reply;
  const sync = await makeConnector(async (url, req) => {
    if (url === endpoint) {
      assert.equal(req.redirect, 'manual');
      reply = await f.fetchImpl(url, req);
      return Response.redirect(location, 302);
    }
    assert.equal(url, location);
    assert.equal(req.method, 'GET');
    assert.equal(req.body, undefined);
    assert.equal(req.redirect, 'error');
    return reply;
  });
  assert.deepEqual(await sync(lead), { id: lead.id, duplicate: false });
});

test('an unexpected redirect is not followed', async () => {
  let calls = 0;
  const sync = await makeConnector(async () => {
    calls++;
    return Response.redirect('https://example.com/', 302);
  });
  await assert.rejects(sync(lead), /could not be confirmed/);
  assert.equal(calls, 1);
});

test('wrong acknowledgement is not accepted', async () => {
  const sync = await makeConnector(async () => Response.json({ ok: true, id: 'other', duplicate: false }));
  await assert.rejects(sync(lead), /INVALID_RESPONSE/);
});

test('invalid configuration is rejected before sending', async () => {
  await assert.rejects(makeConnector(() => assert.fail('No requests expected'), { LEADS_APPS_SCRIPT_URL: 'https://example.com', LEADS_SHARED_SECRET: secret }), /Invalid Sheets connector configuration/);
});
