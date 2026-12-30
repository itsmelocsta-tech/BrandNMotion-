import type { AudioProfile } from "./audioProfile.ts";

export const workflowDirections = {
  broll: ["Establish the subject and setting","Show the subject in its natural action","Capture a meaningful detail","Reveal the result or closing composition"],
  commercial: ["Open with a product or customer hook","Show how the product or service fits the customer’s life","Demonstrate the benefit with supplied details","End with the requested call to action"],
  music: ["Establish the performance or narrative motif","Develop imagery from supplied lyrics and mood","Build visual contrast at the musical transition","Resolve the visual motif"],
  film: ["Establish the scripted scene and cast","Stage the next scripted action","Capture the specified reaction or dialogue","Resolve the final supplied story beat"],
  narration: ["Introduce the first supplied narration beat","Illustrate the next narration beat","Show supporting visual imagery","Resolve the final narration beat"]
} as const;
export type Workflow = keyof typeof workflowDirections;
export type Concept = {id:string; title:string; description:string; direction:string};
export type DirectorOptions = {conceptId?:string; aspectRatio?:string; referenceName?:string; continuityNotes?:string; style?:string; cta?:string; audioProfile?:AudioProfile|null; omitCaptions?:boolean};
export type PlannedShot = { id: number; title: string; prompt: string; seconds: number; camera: string; sound: string; beat?: string; focus?:string; dialogue?:string; caption?:string; motion?:'wide'|'medium'|'close'; };
export type ShotPlan = { description: string; continuity: string; shots: PlannedShot[]; totalSeconds: number; concept?:Concept; aspectRatio?:string; referenceName?:string; audioProfile?:AudioProfile|null; notes?:string[]; };

const clean=(s:string|undefined,max=400)=>s?.trim().replace(/\s+/g,' ').slice(0,max)||'';
const sourceParts=(brief:string)=>brief.split(/\n+|(?<=[.!?])\s+|;\s*|\s+then\s+|\s+followed by\s+/i).map(s=>s.trim()).filter(Boolean);
const calmPattern=/\b(calm|peaceful|quiet|relax(?:ing|ed)?|gentle|meditat\w*|reflect\w*|grief|healing|sunrise|serene|slow|soft|intimate)\b/i;
const energyPattern=/\b(fast|energetic|high.energy|exciting|dance|club|hype|chase|action|adrenaline|intense|upbeat|celebrat\w*)\b/i;
// Do not treat 'no slow motion' as a request for a slow video; explicit visual style wins.
const positiveMoodText=(value:string)=>value.replace(/\b(?:no|not|avoid|without|never)\s+(?:any\s+)?(?:slow[- ]motion|slow|calm|quiet|gentle|soft|fast|energetic|intense|upbeat)\b/gi,'');
const moods=(brief:string, audio?:AudioProfile|null, style?:string)=>{
  const preferred=positiveMoodText(style||'');
  const requested=positiveMoodText(brief);
  const moodText=calmPattern.test(preferred)||energyPattern.test(preferred)?preferred:requested;
  if(calmPattern.test(moodText)&&!energyPattern.test(moodText))return {name:'Reflective / calm',direction:'Patient movement, clear compositions, natural pauses, gentle visual transitions',camera:'Slow stable push or composed stationary framing',sound:'Quiet natural ambience; avoid intrusive effects'};
  if(energyPattern.test(moodText))return {name:'Energetic',direction:'Confident movement and crisp visual accents; keep action readable and grounded',camera:'Controlled tracking or purposeful quick reframing',sound:'Action-synced accents; avoid covering dialogue'};
  if(audio&&audio.dynamicRange>=10)return {name:'Dynamic contrast',direction:'Alternate restrained sections and stronger visual emphasis following the measured energy changes',camera:'Stable subject framing with motivated camera motion',sound:'Use the uploaded track as timing reference; keep its original audio'};
  return {name:'Natural / polished',direction:'Purposeful camera movement, readable action, consistent lighting and natural pacing',camera:'Stable composed movement with a clear point of interest',sound:'Location ambience and motivated action sounds'};
};
export function makeConcepts(brief:string,workflow:Workflow,opts:DirectorOptions={}):Concept[]{
  const anchor=clean(sourceParts(brief)[0],125)||'your supplied idea';
  const m=moods(brief,opts.audioProfile,opts.style);
  const variants:Record<Workflow,Array<[string,string,string]>>={
    commercial:[['Customer benefit','Show the supplied product or service in use, then the outcome and call to action.','Lead with a customer need or product hook; demonstrate the supplied benefit before the CTA.'],['Product hero','Use product or service detail, texture and a clean final brand frame.','Lead with a hero composition; reveal credible details and finish with a readable CTA.'],['Mini-story','Structure the commercial around a brief before-to-after or everyday use moment.','Show a plausible beginning and outcome only where supported by the brief; finish with the CTA.']],
    music:[['Performance-driven','Show the artist or approved subject with visual accents tied to the music.','Performance-first composition; use the supplied lyrics and audio energy without inventing lyrics.'],['Visual narrative','Develop an image motif from the supplied story or lyrics.','Carry one coherent visual metaphor through meaningful changes; preserve the original song meaning.'],['Atmosphere & rhythm','Emphasize color, texture, movement and dynamics.','Alternate visual intensity using supplied mood and measured audio energy, if available.']],
    film:[['Story-first','Follow the supplied scene and dialogue in script order.','Preserve scripted actions in order, assigned speakers, setting and character identity.'],['Character reaction','Prioritize expression, reactions and meaningful changes in blocking.','Balance character performance and scripted actions, no added dialogue.'],['Visual storytelling','Use clear compositions and motivated movement to tell the same scene.','Use visual reveal and composition only where consistent with the supplied script.']],
    broll:[['Natural coverage','Capture the supplied subject and setting with useful, complementary angles.','Establish the scene, observe the requested action, capture details and preserve the atmosphere.'],['Detail & texture','Emphasize details, materials, lighting and small movements.','Use a mix of context and detail; no invented obstacles or conflict.'],['Location & atmosphere','Build varied location coverage and a natural closing frame.','Respect the requested place, time of day and activities; avoid unrelated filler.']],
    narration:[['Literal story','Illustrate the supplied narration in its original order.','Use exact narration beats, preserve wording, and keep visuals easy to understand.'],['Visual metaphor','Support supplied narration with restrained and relevant visual metaphors.','Use only imagery that supports the original meaning, never rewrite the speaker.'],['Documentary coverage','Use credible, illustrative footage for each supplied idea.','Show clear supporting details without inventing factual claims.']]
  };
  return variants[workflow].map(([title,desc,direction],i)=>({id:'concept-'+(i+1),title,description:desc+' Subject: '+anchor+'.',direction:direction+' '+m.direction+'.'}));
}
const frames=[
  {camera:'Wide establishing composition',motion:'wide'},
  {camera:'Medium subject-focused composition',motion:'medium'},
  {camera:'Close-up of the relevant detail or reaction',motion:'close'},
  {camera:'Side view or motivated moving composition',motion:'medium'},
  {camera:'Over-the-shoulder or complementary angle',motion:'medium'},
  {camera:'Wide composition with clear subject placement',motion:'wide'},
  {camera:'Close detail with stable framing',motion:'close'},
  {camera:'Clean closing composition with safe text space',motion:'medium'}
] as const;
export function recommendedShotCount(seconds:number,workflow:Workflow) {
  if(workflow==='commercial'&&seconds===15)return 4;
  if(workflow==='commercial'&&seconds>=10&&seconds<15)return 3;
  return Math.max(1,Math.min(8,Math.ceil(seconds/5)));
}
function distribute(runtime:number,count:number,workflow:Workflow){
  if(workflow==='commercial'&&runtime===15&&count===4)return [3,4,5,3];
  if(workflow==='commercial'&&runtime===10&&count===3)return [3,4,3];
  return Array.from({length:count},(_,i)=>Math.floor(runtime/count)+(i<runtime%count?1:0));
}
function shotBeat(workflow:Workflow,i:number,count:number){
  const beats=workflowDirections[workflow];
  if(count===1)return workflow==='commercial'?beats[0]+'; '+beats[3]:beats[0]+'; '+beats[3];
  if(i===count-1)return beats[3];
  if(i===0)return beats[0];
  return beats[Math.min(2,1+Math.floor((i-1)*2/Math.max(1,count-2)))];
}
/** Offline director: uses the actual brief, supplied dialogue and local measurements, not a remote model. */
export function planShots(description:string,shotCount=4,workflow:Workflow="broll",targetSeconds?:number,opts:DirectorOptions={}):ShotPlan {
  const idea=description.trim();
  if(!idea||idea.length>4600)throw new Error("Describe your scene in 1–4600 characters including location notes.");
  if(!Number.isFinite(shotCount)||!Number.isFinite(targetSeconds??5))throw new Error("Choose a valid shot count and runtime.");
  const runtime=targetSeconds===undefined?Math.max(1,Math.min(8,Math.round(shotCount)))*5:Math.max(1,Math.min(40,Math.round(targetSeconds)));
  const count=Math.min(runtime,Math.max(1,Math.min(8,Math.round(shotCount))));
  const durations=distribute(runtime,count,workflow);
  const parts=sourceParts(idea);
  const spoken=idea.split(/\n/).map(line=>line.trim()).filter(line=>/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,38}:\s*\S/u.test(line)&&!/^(Scene location supplied by creator|Location details|Scene concept):/i.test(line));
  const dialogue=workflow==='film'||workflow==='narration'?spoken:[];
  const notes:string[]=[];
  if(dialogue.length>count)notes.push('Several dialogue lines share a shot. Review spoken timing before generation; wording and speaker labels are preserved.');
  if(!opts.referenceName)notes.push('No reference photo attached. Identity consistency is a text instruction only.');
  if(opts.audioProfile)notes.push('Audio energy and duration are measured locally; no speech, lyrics, key, or genre recognition is claimed.');
  if(workflow==='music'&&!opts.audioProfile)notes.push('No audio measurement supplied. Use the provided lyrics and mood; no audio has been analyzed.');
  const concept=makeConcepts(idea,workflow,opts).find(c=>c.id===opts.conceptId)||makeConcepts(idea,workflow,opts)[0];
  const mood=moods(idea,opts.audioProfile,opts.style);
  const continuity="Keep the same lead character, clothing, face, hairstyle, product, location geography, time of day, weather and visual style throughout. Preserve the creator’s supplied facts, original wording and identities. No surprise characters, altered faces, extra limbs, invented claims, new dialogue or unrequested objects."+
    (opts.referenceName?" Use the attached reference ("+clean(opts.referenceName,180)+") as the visual source of truth; preserve its identity, proportions, wardrobe and style.":"")+
    (opts.continuityNotes?" Creator's continuity lock: "+clean(opts.continuityNotes,700)+".":"");
  const cta=clean(opts.cta,160);
  const shots=durations.map((seconds,i)=>{
    const beat=shotBeat(workflow,i,count);
    const focus=parts[Math.min(parts.length-1,Math.floor(i*parts.length/count))]||idea;
    const camera=frames[i===count-1&&count>1?7:i%frames.length];
    const lines=dialogue.filter((_,j)=>Math.floor(j*count/dialogue.length)===i).join('\n');
    const isClose=workflow==='commercial'&&i===count-1;
    const sound=lines?'Only the named speaker(s) deliver the exact supplied lines; others stay silent. '+mood.sound:opts.audioProfile?'Use the uploaded audio as timing reference; preserve original track in editing. '+mood.sound:mood.sound;
    const style=clean(opts.style,180)||mood.name;
    const measured=opts.audioProfile?.sections[Math.min(opts.audioProfile.sections.length-1,Math.floor(i*opts.audioProfile.sections.length/count))];
    let direction='Show '+clean(focus,450)+'. '+beat+'. '+concept.direction+' Camera: '+camera.camera+'; '+mood.camera+'. Lighting/style: '+style+'; match supplied location and time of day.';
    if(isClose)direction+=' Closing: '+(opts.omitCaptions?'communicate the supplied offer visually without adding text, or leave room for approved spoken CTA. ': '')+(cta?'use the exact supplied call to action “'+cta+'”.':'leave readable room for a truthful brand name and generic “Learn more” call to action, without invented contact details.');
    if(lines)direction+='\nExact speaker lines:\n'+lines+'\nDo not swap speakers or rewrite the lines.';
    if(measured)direction+=' Audio segment '+(measured.label)+': measured relative energy '+measured.energy+'%; match visual energy appropriately, without guessing lyrics.';
    const caption=isClose?(cta||'Learn more'):undefined;
    return {id:i+1,title:"Shot "+(i+1),seconds,beat,focus:clean(focus,450),camera:camera.camera+' — '+mood.camera,sound,...(lines?{dialogue:lines}:{}),...(!opts.omitCaptions&&caption?{caption}:{}),motion:camera.motion,
      prompt:direction+'\nOriginal brief: '+idea+'\n'+continuity+'\nExactly one '+seconds+'-second shot. Aspect ratio '+(opts.aspectRatio||'16:9')+'. No morphing, flicker, duplicate limbs, unrequested captions or camera cuts.'};
  });
  return {description:idea,continuity,shots,totalSeconds:runtime,concept,aspectRatio:opts.aspectRatio||'16:9',...(opts.referenceName?{referenceName:opts.referenceName}:{}),...(opts.audioProfile?{audioProfile:opts.audioProfile}:{}),notes};
}
