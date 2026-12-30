import { type ShotPlan, type Workflow, workflowDirections } from './shotPlanner.ts';
export const DRAFT_KEY = 'bnm-studio-draft-v1';
export const stages = ['idea','plan','preview','edit'] as const;
export type Stage = typeof stages[number];
export type Draft = {
  stage: Stage; workflow: Workflow; prompt: string; duration: number; aspectRatio: string;
  address: string; locationNotes: string; shotPlan: ShotPlan|null; activeShot: number; result: string; planStale: boolean;
};
export const defaults: Draft = {stage:'idea',workflow:'commercial',prompt:'',duration:30,aspectRatio:'16:9',address:'',locationNotes:'',shotPlan:null,activeShot:0,result:'',planStale:false};
export function validPlan(value:unknown):value is ShotPlan {
  if(!value || typeof value!=='object') return false;
  const p=value as ShotPlan;
  return typeof p.description==='string' && typeof p.continuity==='string' &&
    Array.isArray(p.shots) && p.shots.length>0 && p.shots.length<=8 &&
    p.shots.every(s=>s && Number.isInteger(s.id) && typeof s.title==='string' && typeof s.prompt==='string' &&
      typeof s.camera==='string' && typeof s.sound==='string' && Number.isFinite(s.seconds) && s.seconds>0) &&
    Number.isFinite(p.totalSeconds) && p.totalSeconds===p.shots.reduce((n,s)=>n+s.seconds,0);
}
export function parseDraft(raw:string|null):Draft|null {
  try{
    const d=JSON.parse(raw||'null');
    if(!d || typeof d!=='object') return null;
    return {
      stage:stages.includes(d.stage)?d.stage:'idea',
      workflow:Object.hasOwn(workflowDirections,d.workflow)?d.workflow:'commercial',
      prompt:typeof d.prompt==='string'?d.prompt.slice(0,3000):'',
      duration:[5,10,15,20,30,40].includes(d.duration)?d.duration:30,
      aspectRatio:['16:9','9:16','1:1'].includes(d.aspectRatio)?d.aspectRatio:'16:9',
      address:typeof d.address==='string'?d.address.slice(0,300):'',
      locationNotes:typeof d.locationNotes==='string'?d.locationNotes.slice(0,700):'',
      shotPlan:validPlan(d.shotPlan)?d.shotPlan:null,
      activeShot:validPlan(d.shotPlan)&&Number.isInteger(d.activeShot)?Math.max(0,Math.min(d.shotPlan.shots.length-1,d.activeShot)):0,
      result:typeof d.result==='string'?d.result.slice(0,50000):'',
      planStale:d.planStale===true && validPlan(d.shotPlan),
    };
  }catch{return null;}
}
