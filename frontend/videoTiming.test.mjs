import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewTimeline,verifyDuration,PREVIEW_TOLERANCE} from './src/videoTiming.ts';
test('preview frame count represents every selectable duration exactly',()=>{
  for(const seconds of [5,10,15,20,30,40]){
    const {frames,frameDuration}=previewTimeline(seconds);
    assert.equal(frames,seconds*30);
    assert.ok(Math.abs(frames*frameDuration-seconds)<1e-9);
  }
});
test('rejects invalid durations and shortened or corrupted output',()=>{
  for(const value of [0,41,NaN,Infinity])assert.throws(()=>previewTimeline(value));
  for(const value of [3.21,4.24,6,0,NaN,Infinity])assert.throws(()=>verifyDuration(value,5,PREVIEW_TOLERANCE),/requested duration/);
  assert.doesNotThrow(()=>verifyDuration(5.03,5,PREVIEW_TOLERANCE));
});
