const { randomUUID } = require('node:crypto');

const namespace = 'secondshiftLeadDelivery';
const recordId = /^lead_[0-9a-f]{12}$/;
const databaseUrl = /^https:\/\/[a-z0-9-]+(?:\.firebaseio\.com|\.[a-z0-9-]+\.firebasedatabase\.app)\/?$/;
const scriptUrl = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
const permanentErrors = new Set(['UNAUTHORIZED', 'INVALID_LEAD', 'NOT_CONFIGURED', 'BAD_HEADERS', 'INVALID_RESPONSE']);

function createLeadDelivery({ env = process.env, fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  const endpoint = env.LEADS_APPS_SCRIPT_URL?.trim();
  const secret = env.LEADS_SHARED_SECRET;
  const dedicatedDb = Boolean(env.LEADS_FIREBASE_DB_URL || env.LEADS_FIREBASE_DB_SECRET);
  const database = (dedicatedDb ? env.LEADS_FIREBASE_DB_URL : env.FIREBASE_DB_URL)?.trim();
  const databaseSecret = dedicatedDb ? env.LEADS_FIREBASE_DB_SECRET : env.FIREBASE_DB_SECRET;
  const direct = env.LEADS_DELIVERY_MODE === 'direct';
  const requested = Boolean(endpoint || secret || direct);
  const issue = !requested ? null
    : !scriptUrl.test(endpoint || '') || !/^[a-f0-9]{64}$/.test(secret || '') ? 'INVALID_SHEETS_SETTINGS'
    : !direct && (!databaseUrl.test(database || '') || !databaseSecret?.trim()) ? 'DURABLE_STORE_REQUIRED'
    : null;
  const mode = !requested ? 'disabled' : issue ? 'misconfigured' : direct ? 'direct' : 'ready';
  let sender;
  let draining = false;
  let started = false;
  let lastError = null;

  async function readOrWrite(id, { payload, match, query, tag = false } = {}) {
    // No credential, URL or response body from this operation is written to logs.
    const url = new URL(`/${namespace}${id ? '/' + id : ''}.json`, database);
    url.searchParams.set('auth', databaseSecret);
    for (const [key, value] of Object.entries(query || {})) url.searchParams.set(key, JSON.stringify(value));
    try {
      const response = await fetchImpl(url.href, {
        method: payload ? 'PUT' : 'GET',
        headers: {
          ...(payload && { 'Content-Type': 'application/json', 'if-match': match }),
          ...(tag && { 'X-Firebase-ETag': 'true' }),
        },
        body: payload ? JSON.stringify(payload) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(6500),
      });
      if (response.status === 412 && match) return { conflict: true };
      if (!response.ok) throw new Error();
      const etag = response.headers.get('etag');
      if (tag && !etag) throw new Error();
      return { value: await response.json(), etag };
    } catch {
      throw new Error('DURABLE_STORE_UNAVAILABLE');
    }
  }

  async function enqueue(lead) {
    if (mode !== 'ready' || !recordId.test(lead.id)) throw new Error('DELIVERY_NOT_CONFIGURED');
    const record = { lead, state: 'pending', attempts: 0, nextAttemptAt: 0 };
    const result = await readOrWrite(lead.id, { payload: record, match: 'null_etag' });
    if (result.conflict || result.value?.lead?.id !== lead.id) throw new Error('ENQUIRY_NOT_CONFIRMED');
  }

  async function sendToSheets(lead) {
    sender ||= import('./sheets-connector.mjs').then(({ createSheetsConnector }) => createSheetsConnector({ env, fetchImpl }));
    const send = await sender;
    return send({ ...lead, submittedAt: new Date(lead.createdAt).toISOString() });
  }

  async function accept(lead) {
    if (mode === 'direct') return sendToSheets(lead);
    return enqueue(lead);
  }

  async function deliver(id) {
    const { value: record, etag } = await readOrWrite(id, { tag: true });
    if (record?.state !== 'pending' || record.nextAttemptAt > now()) return;

    const lease = randomUUID();
    const claim = await readOrWrite(id, {
      payload: { ...record, lease, nextAttemptAt: now() + 60_000 },
      match: etag,
    });
    if (claim.conflict) return;

    const attempts = record.attempts + 1;
    let outcome;
    try {
      await sendToSheets(record.lead);
      outcome = { state: 'delivered', deliveredAt: new Date(now()).toISOString() };
    } catch (error) {
      const code = permanentErrors.has(error.code) ? error.code
        : ['BUSY', 'WRITE_FAILED'].includes(error.code) ? error.code : 'NOT_CONFIRMED';
      outcome = permanentErrors.has(code)
        ? { state: 'failed', error: code }
        : { state: 'pending', error: code, nextAttemptAt: now() + Math.min(60 * 60_000, 15_000 * 2 ** Math.min(attempts - 1, 8)) };
    }

    const latest = await readOrWrite(id, { tag: true });
    if (latest.value?.lease !== lease) return;
    await readOrWrite(id, { payload: { lead: record.lead, attempts, ...outcome }, match: latest.etag });
  }

  async function drain() {
    if (mode !== 'ready' || draining) return;
    draining = true;
    try {
      const { value } = await readOrWrite(null, {
        query: { orderBy: 'nextAttemptAt', startAt: 0, endAt: now(), limitToFirst: 5 },
      });
      lastError = null;
      for (const id of Object.keys(value || {}).filter(id => recordId.test(id))) await deliver(id);
    } catch {
      lastError = 'DURABLE_STORE_UNAVAILABLE';
    } finally {
      draining = false;
    }
  }

  async function status() {
    const counts = { pending: 0, failed: 0, delivered: 0 };
    const failed = [];
    if (mode !== 'ready') return { mode, issue, counts, failed };
    let rows;
    try {
      rows = (await readOrWrite()).value;
    } catch {
      return { mode, issue: 'DURABLE_STORE_UNAVAILABLE', counts: null, failed };
    }
    for (const [id, row] of Object.entries(rows || {})) {
      if (!recordId.test(id) || !Object.hasOwn(counts, row?.state)) continue;
      counts[row.state]++;
      if (row.state === 'failed' && failed.length < 50) failed.push({
        id, error: permanentErrors.has(row.error) ? row.error : 'UNKNOWN_FAILURE',
      });
    }
    return { mode, issue: lastError, counts, failed };
  }

  async function requeue(id) {
    if (mode !== 'ready' || !recordId.test(id)) return false;
    const { value, etag } = await readOrWrite(id, { tag: true });
    if (value?.state !== 'failed') return false;
    const result = await readOrWrite(id, {
      payload: { lead: value.lead, state: 'pending', attempts: 0, nextAttemptAt: 0 },
      match: etag,
    });
    return !result.conflict;
  }

  async function restoreLeads() {
    if (mode !== 'ready') return [];
    const { value } = await readOrWrite();
    return Object.entries(value || {}).filter(([id, row]) => recordId.test(id) && row?.lead?.id === id)
      .map(([, row]) => row.lead);
  }

  function start(rememberLeads) {
    if (mode === 'misconfigured') console.error('[lead-delivery] ' + issue);
    if (mode !== 'ready' || started) return;
    started = true;
    let restoring = false;
    let restored = false;
    function tick() {
      void drain();
      if (restoring || restored || !rememberLeads) return;
      restoring = true;
      void restoreLeads().then(rememberLeads).then(() => { restored = true; })
        .catch(() => { console.warn('[lead-delivery] Could not restore the dashboard copy yet'); })
        .finally(() => { restoring = false; });
    }
    tick();
    setInterval(tick, 30_000).unref();
  }

  return { mode, accept, enqueue, drain, status, requeue, restoreLeads, start };
}

module.exports = { createLeadDelivery };
