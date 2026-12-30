import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults,parseDraft} from './src/studioDraft.ts';
import {planShots} from './src/shotPlanner.ts';

test('saved draft restores edited shot instructions, stage, and stale flag',()=>{
  const plan=planShots('A local commercial',6,'commercial',30);
  plan.shots[0].prompt='Keep my custom shot instructions';
  const draft={...defaults,prompt:'New idea',shotPlan:plan,activeShot:2,stage:'plan',planStale:true};
  assert.deepEqual(parseDraft(JSON.stringify(draft)),draft);
});
test('invalid device draft falls back safely and clamps selected shot',()=>{
  assert.equal(parseDraft('{broken'),null);
  const result=parseDraft(JSON.stringify({stage:'broken',workflow:'__proto__',duration:999,aspectRatio:'unknown',shotPlan:{shots:[]},activeShot:50,planStale:true}));
  assert.deepEqual(result,defaults);
  const plan=planShots('One clip',1,'film',5);
  assert.equal(parseDraft(JSON.stringify({...defaults,shotPlan:plan,activeShot:50})).activeShot,0);
});
