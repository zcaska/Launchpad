import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { cloudPlanningCapability } from './cloudPlanningCapability';

function makeClient(response: () => Response | Promise<Response>) {
  return createClient('https://test.supabase.co', 'test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async () => response() },
  });
}
assert.equal(await cloudPlanningCapability(makeClient(() => Response.json(true))), true);
assert.equal(await cloudPlanningCapability(makeClient(() => Response.json(false))), false);
assert.equal(await cloudPlanningCapability(makeClient(() => Response.json('true'))), false);
assert.equal(await cloudPlanningCapability(makeClient(() => Response.json(null))), false);
assert.equal(await cloudPlanningCapability(makeClient(() => Response.json({ message: 'missing' }, { status: 404 }))), false);
await assert.rejects(cloudPlanningCapability(makeClient(() => { throw Error('offline'); })), /network request failed/i);
for (const status of [429, 503]) {
  await assert.rejects(cloudPlanningCapability(makeClient(() => Response.json({}, { status }))), /network request failed/i);
}
console.log('Cloud capability detection fails closed.');
