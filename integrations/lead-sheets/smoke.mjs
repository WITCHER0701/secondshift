// Live staging-only test. Supply connector settings via the environment.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createSheetsConnector } from './sheets-connector.mjs';

const sync = createSheetsConnector();
const lead = {
  id: `TEST-${randomUUID()}`, submittedAt: new Date().toISOString(),
  name: 'Connector smoke test', email: 'connector-test@example.com', company: 'Test only',
  industry: '', automationSlugs: ['voice-agent'], timeline: '', message: '=1+1\nTest only — नमस्ते',
};
console.log(`Staging reference: ${lead.id}`);
assert.deepEqual(await sync(lead), { id: lead.id, duplicate: false });
assert.deepEqual(await sync(lead), { id: lead.id, duplicate: true });
console.log('Both acknowledgements confirmed. Verify exactly one matching row in Leads, then delete the staging test row.');
