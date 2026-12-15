// Server only; Node.js 20+. Call from a durable delivery job after the lead is saved.
export function createSheetsConnector({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const endpoint = env.LEADS_APPS_SCRIPT_URL?.trim();
  const secret = env.LEADS_SHARED_SECRET;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint ?? '') ||
      !/^[a-f0-9]{64}$/.test(secret ?? '')) {
    throw new Error('Invalid Sheets connector configuration');
  }
  return async function syncLead(lead) {
    const { id, submittedAt, name, email, company, industry = '', automationSlugs, timeline = '', message = '' } = lead;
    const request = JSON.stringify({ secret, lead: { id, submittedAt, name, email, company, industry, automationSlugs, timeline, message } });
    const signal = AbortSignal.timeout(12000);
    let result;
    try {
      let response = await fetchImpl(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: request,
        redirect: 'manual', signal,
      });
      if ([301, 302, 303].includes(response.status)) {
        const location = new URL(response.headers.get('location') ?? '', endpoint);
        if (location.origin !== 'https://script.googleusercontent.com' || location.username || location.password) throw new Error();
        // ContentService serves its response at a one-time URL. Do not forward the POST body or secret.
        response = await fetchImpl(location.href, { method: 'GET', redirect: 'error', signal });
      }
      if (!response.ok) throw new Error();
      result = await response.json();
    } catch {
      throw Object.assign(new Error('Sheets delivery could not be confirmed'), { code: 'NOT_CONFIRMED' });
    }
    if (result?.ok !== true || result.id !== id || typeof result.duplicate !== 'boolean') {
      const codes = ['UNAUTHORIZED', 'INVALID_LEAD', 'NOT_CONFIGURED', 'BAD_HEADERS', 'BUSY', 'WRITE_FAILED'];
      const code = codes.includes(result?.code) ? result.code : 'INVALID_RESPONSE';
      throw Object.assign(new Error(`Sheets delivery rejected: ${code}`), { code });
    }
    return { id, duplicate: result.duplicate };
  };
}
