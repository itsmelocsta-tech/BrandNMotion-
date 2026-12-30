import { type ShotPlan, type Workflow, workflowDirections } from './shotPlanner.ts';
import { type AudioProfile, validAudioProfile } from './audioProfile.ts';
export const DURATIONS=[4,5,6,8,10,15,20,30,40] as const;
export const DRAFT_KEY = 'bnm-studio-draft-v1';
export const stages = ['idea','plan','preview','edit'] as const;
export type Stage = typeof stages[number];
export type Draft = {
  stage: Stage; workflow: Workflow; prompt: string; duration: number; aspectRatio: string;
  address: string; locationNotes: string; style:string; cta:string; continuityNotes:string; conceptId:string; referenceName:string; audioProfile:AudioProfile|null; omitCaptions:boolean; planApproved:boolean; shotPlan: ShotPlan|null; activeShot: number; result: string; planStale: boolean;
};
export const defaults: Draft = {stage:'idea',workflow:'commercial',prompt:'',duration:30,aspectRatio:'16:9',address:'',locationNotes:'',style:'',cta:'',continuityNotes:'',conceptId:'concept-1',referenceName:'',audioProfile:null,omitCaptions:false,planApproved:false,shotPlan:null,activeShot:0,result:'',planStale:false};
export function validPlan(value:unknown):value is ShotPlan {
  if(!value || typeof value!=='object') return false;
  const p=value as ShotPlan;
  return typeof p.description==='string' && typeof p.continuity==='string' &&
    Array.isArray(p.shots) && p.shots.length>0 && p.shots.length<=8 &&
    p.shots.every(s=>s && Number.isInteger(s.id) && typeof s.title==='string' && typeof s.prompt==='string' &&
      typeof s.camera==='string' && typeof s.sound==='string' && s.prompt.length<=16000 && Number.isFinite(s.seconds) && s.seconds>0 && s.seconds<=40 && (s.focus===undefined||typeof s.focus==='string') && (s.caption===undefined||typeof s.caption==='string')) && new Set(p.shots.map(s=>s.id)).size===p.shots.length && (p.notes===undefined||(Array.isArray(p.notes)&&p.notes.every(n=>typeof n==='string'))) && (p.concept===undefined||(typeof p.concept?.title==='string'&&typeof p.concept?.description==='string')) &&
    Number.isFinite(p.totalSeconds) && p.totalSeconds<=40 && p.totalSeconds===p.shots.reduce((n,s)=>n+s.seconds,0);
}
export function parseDraft(raw:string|null):Draft|null {
  try{
    const d=JSON.parse(raw||'null');
    if(!d || typeof d!=='object') return null;
    return {
      stage:stages.includes(d.stage)?d.stage:'idea',
      workflow:Object.hasOwn(workflowDirections,d.workflow)?d.workflow:'commercial',
      prompt:typeof d.prompt==='string'?d.prompt.slice(0,3000):'',
      duration:DURATIONS.includes(d.duration)?d.duration:30,
      aspectRatio:['16:9','9:16','1:1'].includes(d.aspectRatio)?d.aspectRatio:'16:9',
      address:typeof d.address==='string'?d.address.slice(0,300):'',
      locationNotes:typeof d.locationNotes==='string'?d.locationNotes.slice(0,700):'',
      style:typeof d.style==='string'?d.style.slice(0,180):'',
      cta:typeof d.cta==='string'?d.cta.slice(0,160):'',
      continuityNotes:typeof d.continuityNotes==='string'?d.continuityNotes.slice(0,700):'',
      conceptId:['concept-1','concept-2','concept-3'].includes(d.conceptId)?d.conceptId:'concept-1',
      referenceName:typeof d.referenceName==='string'?d.referenceName.slice(0,180):'',
      audioProfile:validAudioProfile(d.audioProfile)?d.audioProfile:null,
      omitCaptions:d.omitCaptions===true,
      planApproved:d.planApproved===true&&d.planStale!==true&&validPlan(d.shotPlan),
      shotPlan:validPlan(d.shotPlan)?d.shotPlan:null,
      activeShot:validPlan(d.shotPlan)&&Number.isInteger(d.activeShot)?Math.max(0,Math.min(d.shotPlan.shots.length-1,d.activeShot)):0,
      result:typeof d.result==='string'?d.result.slice(0,50000):'',
      planStale:d.planStale===true && validPlan(d.shotPlan),
    };
  }catch{return null;}
}
