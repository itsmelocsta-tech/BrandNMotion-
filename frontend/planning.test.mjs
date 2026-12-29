import test from 'node:test';
import assert from 'node:assert/strict';
import {planShots,workflowDirections} from './src/shotPlanner.ts';
test('all existing workflows honor requested runtime, continuity and user brief',()=>{
 for(const workflow of Object.keys(workflowDirections)){
   const p=planShots('Launch AIM: awareness, intention and motion',6,workflow,30);
   assert.equal(p.totalSeconds,30);assert.equal(p.shots.length,6);
   assert.ok(p.shots.every(shot=>shot.prompt.includes('Launch AIM')&&shot.prompt.includes('Keep the same lead character')));
 }
});
test('shot plan rejects empty brief and distributes duration exactly',()=>{
 assert.throws(()=>planShots(' '));
 assert.equal(planShots('test',4,'commercial',13).totalSeconds,13);
});
