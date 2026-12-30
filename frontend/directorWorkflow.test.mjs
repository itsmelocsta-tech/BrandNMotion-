import test from 'node:test';
import assert from 'node:assert/strict';
import {makeConcepts,planShots,recommendedShotCount} from './src/shotPlanner.ts';
import {measureAudio,validAudioProfile} from './src/audioProfile.ts';
import {storyboardSegments,segmentAt,providerPromptPackage} from './src/storyboardPreview.ts';
import {defaults,parseDraft} from './src/studioDraft.ts';
test('short commercials include every required beat and closing CTA; exact 15s production template',()=>{
  const p=planShots('Mobile detailing: clean sedan; polish the vehicle; customer collects keys',recommendedShotCount(15,'commercial'),'commercial',15,{cta:'Book your detail today',referenceName:'car.png',aspectRatio:'9:16'});
  assert.deepEqual(p.shots.map(s=>s.seconds),[3,4,5,3]);
  assert.match(p.shots.at(-1).prompt,/Book your detail today/);
  assert.equal(p.shots.at(-1).caption,'Book your detail today');
  assert.ok(p.shots.every(s=>s.prompt.includes('car.png')&&s.prompt.includes('9:16')));
  for(const n of [4,5,6,8,10,15,20,30,40]){
    const q=planShots('A short product ad',recommendedShotCount(n,'commercial'),'commercial',n);
    assert.equal(q.shots.reduce((sum,s)=>sum+s.seconds,0),n);
    assert.match(q.shots.at(-1).prompt,/call to action/i);
  }
});
test('B-roll honors calm mood instead of injecting pursuit or tension; concepts are different',()=>{
  const brief='Peaceful outdoor walk at sunrise; trees and dew; relaxed movement';
  const concepts=makeConcepts(brief,'broll');
  assert.equal(new Set(concepts.map(c=>c.direction)).size,3);
  const p=planShots(brief,4,'broll',20,{conceptId:concepts[2].id});
  assert.equal(p.concept.id,concepts[2].id);
  assert.ok(p.shots.every(s=>!/(urgent action|rising tension|intensify the pursuit|new obstacle)/i.test(s.beat)));
  assert.ok(p.shots.every(s=>s.camera.includes('Slow stable')));
});
test('speaker labels and exact dialogue survive in original order',()=>{
  const plan=planShots('CJ enters the control room.\nN2: Welcome to headquarters.\nCJ: I want a refund.',2,'film',8);
  assert.equal(plan.shots.map(s=>s.dialogue).filter(Boolean).join('\n'),'N2: Welcome to headquarters.\nCJ: I want a refund.');
  assert.ok(plan.shots.every(s=>s.prompt.includes('Do not swap speakers')));
});
test('different local audio signals produce actual distinct measured energy; silence not mistaken for intensity',()=>{
  const first=new Float32Array(4000).fill(.05);first.fill(.7,2000);
  const second=new Float32Array(4000).fill(.7);second.fill(.05,2000);
  const a=measureAudio([first],1000,'a.wav'),b=measureAudio([second],1000,'b.wav');
  assert.equal(a.duration,4);assert.ok(validAudioProfile(a));
  assert.ok(a.sections[0].energy<a.sections.at(-1).energy);
  assert.ok(b.sections[0].energy>b.sections.at(-1).energy);
  assert.equal(measureAudio([new Float32Array(4000)],1000,'silent.wav').sections[0].energy,0);
  const p=planShots('An R&B performance',4,'music',20,{audioProfile:a});
  assert.ok(p.shots.every(s=>s.prompt.includes('measured relative energy')));
});
test('storyboard renderer receives edited direction with exact boundaries; selected shot uses own runtime',()=>{
  const p=planShots('An AIM commercial',4,'commercial',15);
  p.shots[1].prompt='CUSTOM EDIT: close-up of the purple arrow';
  const seg=storyboardSegments(p);
  assert.equal(seg.reduce((n,s)=>n+s.seconds,0),15);
  assert.equal(segmentAt(seg,3).segment.text,p.shots[1].prompt);
  assert.equal(segmentAt(seg,15).segment.id,4);
  assert.equal(storyboardSegments(p,2)[0].seconds,4);
  assert.match(providerPromptPackage(p,'16:9'),/CUSTOM EDIT: close-up of the purple arrow/);
  assert.match(providerPromptPackage(p,'16:9'),/External generation is disabled/);
});
test('saved drafts retain source metadata and approval; edits or stale plan revoke approval',()=>{
  const p=planShots('An AIM commercial',4,'commercial',15,{referenceName:'aim.png'});
  const d={...defaults,shotPlan:p,planApproved:true,referenceName:'aim.png',duration:15,stage:'preview'};
  assert.deepEqual(parseDraft(JSON.stringify(d)),JSON.parse(JSON.stringify(d)));
  assert.equal(parseDraft(JSON.stringify({...d,planStale:true})).planApproved,false);
  for(const duration of [4,6,8])assert.equal(parseDraft(JSON.stringify({...d,duration})).duration,duration);
});

test('N2 It no-slow-motion language does not force calm, and explicit style guides pace',()=>{
  const p=planShots('Comedic character reveal; no slow motion; preserve the original voice',3,'film',15,{style:'Energetic animated comedy'});
  assert.ok(p.shots.every(s=>!s.camera.includes('Slow stable')));
  assert.ok(p.shots.every(s=>s.camera.includes('Controlled tracking')));
  const fallback=planShots('Character reveal; no slow motion',3,'film',15);
  assert.ok(fallback.shots.every(s=>!s.camera.includes('Slow stable')));
});
