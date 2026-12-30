import type { ShotPlan } from "./shotPlanner.ts";
export type PreviewSegment={id:number;seconds:number;title:string;text:string;motion:'wide'|'medium'|'close';caption?:string};
export function storyboardSegments(plan:ShotPlan,selectedId?:number):PreviewSegment[]{
  const shots=selectedId===undefined?plan.shots:plan.shots.filter(s=>s.id===selectedId);
  if(!shots.length)throw Error("Choose an existing storyboard shot.");
  return shots.map(s=>({id:s.id,seconds:s.seconds,title:s.title,text:s.prompt.trim(),motion:s.motion||'medium',caption:s.caption}));
}
export function segmentAt(segments:PreviewSegment[],seconds:number){
  if(!segments.length)throw Error("No preview shots.");
  let start=0;
  for(const [i,s] of segments.entries()){
    if(seconds<start+s.seconds||i===segments.length-1)return {segment:s,index:i,elapsed:Math.min(s.seconds,Math.max(0,seconds-start)),start};
    start+=s.seconds;
  }
  throw Error("Invalid preview timeline.");
}
export function providerPromptPackage(plan:ShotPlan,ratio:string){
  return ["BRANDNMOTION — KLING-READY PRODUCTION PACKAGE","External generation is disabled in $0 mode. This is a copy-ready direction package, not generated footage.","Project duration: "+plan.totalSeconds+"s | Aspect ratio: "+ratio,"Concept: "+(plan.concept?.title||"Creator's plan"),"Reference: "+(plan.referenceName||"None attached")+" (attach the original file in the provider manually)","CONTINUITY\n"+plan.continuity,...plan.shots.map(s=>s.title+" / "+s.seconds+"s\n"+s.prompt+"\nSound: "+s.sound), "Review every clip against the approved reference, script and duration before editing. Provider-specific clip length and price must be confirmed before submitting."].join('\n\n');
}
