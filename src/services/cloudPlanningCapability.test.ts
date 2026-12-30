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
assert.equal(await cloudPlanningCapability(makeClient(() => { throw Error('offline'); })), false);
console.log('Cloud capability detection fails closed.');
