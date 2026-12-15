const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createLeadDelivery } = require('./delivery');

const env = {
  LEADS_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/TestDestination/exec',
  LEADS_SHARED_SECRET: 'b'.repeat(64),
  LEADS_FIREBASE_DB_URL: 'https://test-project-default-rtdb.firebaseio.com',
  LEADS_FIREBASE_DB_SECRET: 'test-database-secret',
};
const lead = {
  id: 'lead_012345abcdef',
  createdAt: '2026-12-15T08:03:12.000Z',
  name: 'Fictional Client',
  email: 'lead-test@example.com',
  company: 'Sample Business',
  industry: '',
  automationSlugs: ['voice-agent'],
  timeline: '',
  message: '=1+1\nनमस्ते',
};

function fixture() {
  let time = Date.parse(lead.createdAt);
  let version = 0;
  let sends = 0;
  let mode;
  let storageDown = false;
  const records = new Map();
  const rows = new Map();
  const fetchImpl = async (url, options) => {
    const target = new URL(url);
    const body = options.body ? JSON.parse(options.body) : null;
    if (target.origin === env.LEADS_FIREBASE_DB_URL) {
      assert.equal(target.searchParams.get('auth'), env.LEADS_FIREBASE_DB_SECRET);
      if (storageDown) return new Response(null, { status: 503 });
      const id = target.pathname.match(/^\/secondshiftLeadDelivery\/([^/]+)\.json$/)?.[1];
      if (!id) {
        assert.equal(target.pathname, '/secondshiftLeadDelivery.json');
        let batch = [...records];
        if (target.searchParams.has('orderBy')) {
          assert.equal(JSON.parse(target.searchParams.get('orderBy')), 'nextAttemptAt');
          const until = JSON.parse(target.searchParams.get('endAt'));
          const limit = JSON.parse(target.searchParams.get('limitToFirst'));
          batch = batch.filter(([, row]) => row.value.nextAttemptAt >= 0 && row.value.nextAttemptAt <= until)
            .sort((a, b) => a[1].value.nextAttemptAt - b[1].value.nextAttemptAt).slice(0, limit);
        }
        return Response.json(Object.fromEntries(batch.map(([key, row]) => [key, row.value])));
      }
      const current = records.get(id);
      const etag = current?.etag || 'null_etag';
      if (options.method === 'GET') return Response.json(current?.value || null, { headers: { etag } });
      assert.equal(options.method, 'PUT');
      if (options.headers['if-match'] !== etag) return new Response(null, { status: 412 });
      records.set(id, { etag: 'revision-' + ++version, value: body });
      return Response.json(body);
    }
    assert.equal(url, env.LEADS_APPS_SCRIPT_URL);
    assert.equal(body.secret, env.LEADS_SHARED_SECRET);
    assert.equal(body.lead.submittedAt, new Date(body.lead.submittedAt).toISOString());
    sends++;
    if (mode === 'invalid') return Response.json({ ok: false, code: 'BAD_HEADERS' });
    if (mode === 'busy') return Response.json({ ok: false, code: 'BUSY' });
    const duplicate = rows.has(body.lead.id);
    if (!duplicate) rows.set(body.lead.id, { ...body.lead, followUp: 'New' });
    if (mode === 'lose-ack') throw new Error('Simulated connection loss after the sheet accepted the row');
    return Response.json({ ok: true, id: body.lead.id, duplicate });
  };
  return {
    records, rows, fetchImpl,
    worker: (configuration = env) => createLeadDelivery({ env: configuration, fetchImpl, now: () => time }),
    advance: (ms) => { time += ms; },
    sheets: (value) => { mode = value; },
    databaseDown: (value) => { storageDown = value; },
    sends: () => sends,
  };
}

test('direct mode requires a Sheets acknowledgement and deduplicates a retry without Firebase', async () => {
  const fx = fixture();
  const direct = fx.worker({
    LEADS_APPS_SCRIPT_URL: env.LEADS_APPS_SCRIPT_URL,
    LEADS_SHARED_SECRET: env.LEADS_SHARED_SECRET,
    LEADS_DELIVERY_MODE: 'direct',
  });
  assert.equal((await direct.status()).mode, 'direct');
  fx.sheets('lose-ack');
  await assert.rejects(direct.accept(lead), { code: 'NOT_CONFIRMED' });
  fx.sheets(undefined);
  assert.deepEqual(await direct.accept(lead), { id: lead.id, duplicate: true });
  assert.equal(fx.rows.get(lead.id).email, lead.email);
  assert.equal(fx.records.size, 0);
  assert.equal(fx.rows.size, 1);
});

test('preserves a retry after a worker restart and deduplicates a lost Sheets acknowledgement', async () => {
  const fx = fixture();
  const first = fx.worker();
  await first.enqueue(lead);
  assert.deepEqual(await first.restoreLeads(), [lead]);
  fx.sheets('busy');
  await first.drain();
  assert.equal(fx.records.get(lead.id).value.error, 'BUSY');
  await first.drain();
  assert.equal(fx.sends(), 1, 'backoff prevents sending before the retry is due');
  const restarted = fx.worker();
  fx.advance(15_000);
  fx.sheets('lose-ack');
  await restarted.drain();
  assert.equal(fx.rows.get(lead.id).message, lead.message);
  assert.equal(fx.rows.get(lead.id).submittedAt, lead.createdAt);
  fx.rows.get(lead.id).followUp = 'Contacted';
  assert.equal((await restarted.status()).counts.pending, 1);
  fx.advance(30_000);
  fx.sheets('ok');
  await Promise.all([restarted.drain(), fx.worker().drain()]);
  assert.equal((await restarted.status()).counts.delivered, 1);
  assert.equal(fx.rows.size, 1);
  assert.equal(fx.rows.get(lead.id).followUp, 'Contacted');
  assert.equal(fx.sends(), 3);
});

test('exposes a safe failure and lets an operator requeue it', async () => {
  const fx = fixture();
  const worker = fx.worker();
  await worker.enqueue(lead);
  fx.sheets('invalid');
  await worker.drain();
  const status = await worker.status();
  assert.deepEqual(status.failed, [{ id: lead.id, error: 'BAD_HEADERS' }]);
  assert.doesNotMatch(JSON.stringify(status), /@|https:\/\//);
  assert.equal(await worker.requeue(lead.id), true);
  fx.sheets('ok');
  await worker.drain();
  assert.equal((await worker.status()).counts.delivered, 1);
  assert.equal(await worker.requeue(lead.id), false);
});

test('keeps Sheets off when blank or missing durable storage, and rejects unconfirmed storage', async () => {
  const fx = fixture();
  assert.equal((await fx.worker({}).status()).mode, 'disabled');
  assert.equal((await fx.worker({ LEADS_APPS_SCRIPT_URL: '', LEADS_SHARED_SECRET: '' }).status()).mode, 'disabled');
  const partial = fx.worker({ LEADS_APPS_SCRIPT_URL: env.LEADS_APPS_SCRIPT_URL, LEADS_SHARED_SECRET: env.LEADS_SHARED_SECRET });
  assert.equal((await partial.status()).issue, 'DURABLE_STORE_REQUIRED');
  await assert.rejects(partial.enqueue(lead), /DELIVERY_NOT_CONFIGURED/);
  const ready = fx.worker();
  fx.databaseDown(true);
  await assert.rejects(ready.enqueue(lead), /DURABLE_STORE_UNAVAILABLE/);
  assert.equal(fx.sends(), 0);
});

test('website returns the persisted reference and defers Sheets while keeping the admin record', async () => {
  const fx = fixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secondshift-enquiry-test-'));
  const originalFetch = global.fetch;
  Object.assign(process.env, env, {
    SECONDSHIFT_DB: path.join(dir, 'lab.json'),
    CLOUD_GIST_TOKEN: '',
    FIREBASE_DB_URL: '',
  });
  global.fetch = (url, options) => String(url).startsWith(env.LEADS_FIREBASE_DB_URL)
    ? fx.fetchImpl(url, options) : originalFetch(url, options);
  let server;
  try {
    const { app } = require('../../server');
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const submit = (body) => originalFetch(base + '/api/deals', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const malformed = await submit({ ...lead, automationSlugs: ['not-a-service'] });
    assert.equal(malformed.status, 400);
    assert.equal(fx.records.size, 0);
    const response = await submit({ ...lead, id: 'visitor-chosen-id', createdAt: lead.createdAt, automationSlugs: ['voice-agent', 'voice-agent'] });
    assert.equal(response.status, 200);
    const receipt = await response.json();
    assert.match(receipt.id, /^lead_[a-f0-9]{12}$/);
    assert.notEqual(receipt.id, lead.id);
    assert.equal(fx.records.get(receipt.id).value.state, 'pending');
    const saved = JSON.parse(fs.readFileSync(process.env.SECONDSHIFT_DB)).leads[0];
    assert.equal(saved.id, receipt.id);
    assert.deepEqual(saved.automationSlugs, ['voice-agent']);
    assert.notEqual(saved.createdAt, lead.createdAt);
    assert.equal(saved.message, lead.message);
    assert.equal(fx.sends(), 0);
    await fx.worker().drain();
    const sheetRow = fx.rows.get(receipt.id);
    assert.equal(sheetRow.submittedAt, saved.createdAt);
    assert.equal(sheetRow.email, saved.email);
    assert.equal(sheetRow.message, saved.message);
    assert.equal(fx.rows.size, 1);
    assert.equal((await originalFetch(base + '/admin/api/lead-delivery')).status, 401);
    fx.databaseDown(true);
    assert.equal((await submit(lead)).status, 503);
    assert.equal(fx.records.size, 1);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    global.fetch = originalFetch;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
