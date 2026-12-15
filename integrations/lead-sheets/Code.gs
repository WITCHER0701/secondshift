// Google Apps Script (V8). Enable the advanced Google Sheets API service.
const LEAD_COLUMNS = ['Deal reference', 'Submitted at (UTC)', 'Name', 'Work email', 'Company', 'Industry', 'Services', 'Timeline', 'Brief', 'Follow-up status', 'Next follow-up', 'Notes'];
const SERVICE_SLUGS = ['social-content-publishing', 'voice-agent', 'website-development'];

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function matchesSecret_(provided, expected) {
  if (typeof provided !== 'string' || provided.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}

function validLead_(lead) {
  const text = (v, limit, required = false) => typeof v === 'string' && v.length <= limit && (!required || v.trim().length > 0);
  return lead && text(lead.id, 128, true) && lead.id === lead.id.trim() &&
    text(lead.submittedAt, 24, true) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(lead.submittedAt) &&
    Number.isFinite(Date.parse(lead.submittedAt)) && new Date(lead.submittedAt).toISOString() === lead.submittedAt &&
    text(lead.name, 500, true) && text(lead.email, 320, true) && /^[^\s@]+@[^\s@]+$/.test(lead.email) &&
    text(lead.company, 500, true) && text(lead.industry, 300) && text(lead.timeline, 300) && text(lead.message, 20000) &&
    Array.isArray(lead.automationSlugs) && lead.automationSlugs.length > 0 &&
    new Set(lead.automationSlugs).size === lead.automationSlugs.length && lead.automationSlugs.every(s => SERVICE_SLUGS.includes(s));
}

function doPost(e) {
  const fail = code => json_({ ok: false, code });
  const content = e && e.postData && e.postData.contents;
  if (typeof content !== 'string' || content.length > 131072) return fail('INVALID_LEAD');
  let request;
  try { request = JSON.parse(content); } catch (_) { return fail('INVALID_LEAD'); }
  const config = PropertiesService.getScriptProperties();
  const secret = config.getProperty('LEADS_SHARED_SECRET') || '';
  const sheetId = config.getProperty('LEADS_SPREADSHEET_ID');
  if (!/^[a-f0-9]{64}$/.test(secret) || !sheetId) return fail('NOT_CONFIGURED');
  if (!request || !matchesSecret_(request.secret, secret)) return fail('UNAUTHORIZED');
  const lead = request.lead;
  if (!validLead_(lead)) return fail('INVALID_LEAD');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return fail('BUSY');
  try {
    const values = Sheets.Spreadsheets.Values;
    const existing = values.get(sheetId, 'Leads!A1:L1').values || [];
    const opts = { valueInputOption: 'RAW' };
    if (!existing.length) {
      values.update({ values: [LEAD_COLUMNS] }, sheetId, 'Leads!A1:L1', opts);
    } else if (LEAD_COLUMNS.some((header, i) => existing[0][i] !== header)) {
      return fail('BAD_HEADERS');
    }
    const ids = values.get(sheetId, 'Leads!A2:A', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [];
    if (ids.some(row => row[0] === lead.id)) return json_({ ok: true, id: lead.id, duplicate: true });
    const row = [lead.id, lead.submittedAt, lead.name, lead.email, lead.company, lead.industry, lead.automationSlugs.join(', '), lead.timeline, lead.message, 'New', '', ''];
    values.append({ values: [row] }, sheetId, 'Leads!A:L', { ...opts, insertDataOption: 'INSERT_ROWS' });
    return json_({ ok: true, id: lead.id, duplicate: false });
  } catch (_) {
    return fail('WRITE_FAILED');
  } finally {
    lock.releaseLock();
  }
}
