import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clapperboard, Download, Film, FolderOpen, Image, LockKeyhole, MapPin, Mic, Music2, Plus, Sparkles, Video, X } from 'lucide-react';
import { renderVideo } from './videoRenderer';
import { assembleVideo } from './assembleVideo';
import { planShots, type ShotPlan } from './shotPlanner';
import { type Production } from './productionController';
import { DRAFT_KEY, defaults, parseDraft, validPlan, type Draft, type Stage } from './studioDraft';
import './App.css';

const choices = [
  {id:'commercial',title:'Commercial',description:'Promote a business, product or service.',icon:Sparkles,question:'What are we promoting today?',hint:'Tell us what you’re promoting, who it’s for, and what makes it special.',examples:['A 30-second ad for AIM, an app that helps people stay focused on their goals.','A mobile auto detailing service with before-and-after shots.','A grand opening for a neighborhood coffee shop.']},
  {id:'music',title:'Music video',description:'Turn a song or performance into a visual plan.',icon:Music2,question:'What is your song about?',hint:'Describe the vibe, genre and story, or paste your own lyrics. The free planner uses your description; it does not listen to the audio.',examples:['A confident hip-hop track with night scenes and a high-energy performance.','An uplifting R&B song about a fresh start, with warm sunrise visuals.','A fast-paced dance track with colorful lights and a group of dancers.']},
  {id:'film',title:'Movie or animation',description:'Plan a scene, trailer or scripted story.',icon:Clapperboard,question:'What happens in your scene?',hint:'Tell your story or paste your script. Include the characters and the look you want to keep consistent.',examples:['A stylized animated teenager discovers a hidden control room inside his mind.','A suspenseful trailer about two friends finding a mysterious object.','A short comedy scene where a character tries to impress someone and things go wrong.']},
  {id:'broll',title:'Extra footage',description:'Plan supporting shots for a video you’re making.',icon:Video,question:'What footage do you need?',hint:'Describe the place, people, action and feeling you want to capture.',examples:['Close-ups of a freshly detailed car, with water droplets and a glossy finish.','A busy city street at sunset, with people walking and warm storefront lights.','A peaceful outdoor morning with a person walking toward their destination.']},
  {id:'narration',title:'Voiceover video',description:'Match visuals to a narration or spoken story.',icon:Mic,question:'What will the voiceover say?',hint:'Paste your own narration or explain the story you’re telling. The planner will suggest visuals for it.',examples:['A motivational message about turning your intentions into daily action.','A simple introduction to a small business and the people behind it.','A narrated explanation of how to set one goal and stay consistent.']},
] as const;
const steps: {id:Stage;title:string;icon:typeof Film}[] = [
  {id:'idea',title:'Your idea',icon:Sparkles},{id:'plan',title:'Shot plan',icon:Clapperboard},
  {id:'preview',title:'Preview',icon:Image},{id:'edit',title:'Edit & export',icon:Film},
];
const formats=[{value:'16:9',label:'Wide (16:9)',desc:'YouTube, TV'},{value:'9:16',label:'Tall (9:16)',desc:'Reels, Shorts'},{value:'1:1',label:'Square (1:1)',desc:'Social posts'}];
function restoreProduction():{plan:ShotPlan;production:Production}|null {
  try{
    const d=JSON.parse(localStorage.getItem('bnm-production-v1')||'null');
    return validPlan(d?.plan) && Array.isArray(d?.production?.shots) && typeof d.production.fingerprint==='string' ? d : null;
  }catch{return null;}
}
function initialDraft(legacy:ReturnType<typeof restoreProduction>):Draft {
  try{const draft=parseDraft(localStorage.getItem(DRAFT_KEY));if(draft)return draft;}catch{/* optional device storage */}
  return legacy ? {...defaults,prompt:legacy.plan.description,shotPlan:legacy.plan,stage:'plan',duration:[5,10,15,20,30,40].includes(legacy.plan.totalSeconds)?legacy.plan.totalSeconds:30,aspectRatio:formats.some(f=>f.value===legacy.production.aspectRatio)?legacy.production.aspectRatio:'16:9'} : {...defaults};
}
function downloadText(name:string,text:string,type='text/plain'){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Disclosure({title,children,open}:{title:string;children:ReactNode;open?:boolean}){
  return <details className="disclosure" open={open}><summary>{title}<ChevronDown size={18} aria-hidden="true"/></summary><div className="disclosure-content">{children}</div></details>;
}
function Progress({label,value}:{label:string;value:number}){
  return <div className="progress-box" role="status"><span>{label} <strong>{value}%</strong></span><progress max="100" value={value} aria-label={label}/><small>Keep this tab open until the video is ready.</small></div>;
}
const cameraLabels=['Wide shot','Medium shot','Close-up','Low-angle shot','Over-the-shoulder shot','Wide reveal','Side view','Final close-up'];

export default function App(){
  const [legacy]=useState(restoreProduction);
  const [draft,setDraft]=useState(()=>initialDraft(legacy));
  const {stage,workflow,prompt,duration,aspectRatio,address,locationNotes,shotPlan,activeShot,result,planStale}=draft;
  const [saveState,setSaveState]=useState<'saved'|'unavailable'>('saved');
  const [error,setError]=useState('');
  const [reference,setReference]=useState<File|null>(null);
  const [referenceUrl,setReferenceUrl]=useState('');
  const [rendering,setRendering]=useState(false);
  const [progress,setProgress]=useState(0);
  const [videoUrl,setVideoUrl]=useState('');
  const [videoExtension,setVideoExtension]=useState('webm');
  const [renderError,setRenderError]=useState('');
  const [clips,setClips]=useState<File[]>([]);
  const [soundtrack,setSoundtrack]=useState<File|null>(null);
  const [assembling,setAssembling]=useState(false);
  const [assemblyProgress,setAssemblyProgress]=useState(0);
  const [assembledUrl,setAssembledUrl]=useState('');
  const [assemblyExtension,setAssemblyExtension]=useState('webm');
  const [assemblyStatus,setAssemblyStatus]=useState('');
  const [crossfade,setCrossfade]=useState(0.5);
  const [soundtrackVolume,setSoundtrackVolume]=useState(1);
  const heading=useRef<HTMLHeadingElement>(null);
  const mounted=useRef(false);
  const busy=rendering||assembling;
  const choice=choices.find(item=>item.id===workflow)||choices[0];
  const selectedShot=shotPlan?.shots[Math.min(activeShot,shotPlan.shots.length-1)];
  const sceneBrief=[prompt.trim(),address.trim()?('Scene location supplied by creator: '+address.trim()+'.'):'',locationNotes.trim()?('Location details: '+locationNotes.trim()+'.'):''].filter(Boolean).join('\n');

  useEffect(()=>{
    let status:'saved'|'unavailable'='saved';
    try{localStorage.setItem(DRAFT_KEY,JSON.stringify(draft));}
    catch{status='unavailable';}
    const timer=window.setTimeout(()=>setSaveState(status),0);
    return()=>window.clearTimeout(timer);
  },[draft]);
  useEffect(()=>{
    if(mounted.current){heading.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
    else mounted.current=true;
  },[stage]);
  useEffect(()=>()=>{if(referenceUrl)URL.revokeObjectURL(referenceUrl);},[referenceUrl]);
  const chooseReference=(file:File|null)=>{
    setReference(file);setReferenceUrl(file?URL.createObjectURL(file):'');
  };
  useEffect(()=>()=>{if(videoUrl)URL.revokeObjectURL(videoUrl);},[videoUrl]);
  useEffect(()=>()=>{if(assembledUrl)URL.revokeObjectURL(assembledUrl);},[assembledUrl]);

  const update=(patch:Partial<Draft>)=>setDraft(d=>({...d,...patch}));
  const invalidatePlan=(patch:Partial<Draft>)=>{setError('');setDraft(d=>({...d,...patch,planStale:!!d.shotPlan}));};
  const go=(next:Stage)=>{if(busy)return;setError('');update({stage:next});};
  const makePlan=()=>{
    if(!sceneBrief.trim()){setError('Tell us what you want to make first.');return;}
    try{
      const plan=planShots(sceneBrief.slice(0,3000),Math.ceil(duration/5),workflow,duration);
      update({shotPlan:plan,activeShot:0,result:'',planStale:false,stage:'plan'});setError('');
    }catch(e){setError(e instanceof Error?e.message:'Could not make a shot plan. Try a shorter idea.');}
  };
  const makeTreatment=()=>{
    if(!shotPlan)return;
    update({result:'LOCAL CREATIVE TREATMENT — offline template-based planning\n\n'+shotPlan.description+'\n\n'+shotPlan.shots.map(shot=>shot.title+' ('+shot.seconds+'s)\n'+shot.prompt+'\nSound: '+shot.sound).join('\n\n')});
  };
  const makePreview=async()=>{
    if(busy)return;
    setRendering(true);setRenderError('');setProgress(0);
    try{
      const blob=await renderVideo({prompt:prompt||result||'BrandNMotion motion preview',duration,aspectRatio,reference,onProgress:setProgress});
      setVideoExtension(blob.type.includes('mp4')?'mp4':'webm');setVideoUrl(URL.createObjectURL(blob));
    }catch(e){setRenderError(e instanceof Error?e.message:'Preview failed. Try again.');}
    finally{setRendering(false);}
  };
  const exportSequence=async()=>{
    if(busy||!clips.length)return;
    setAssembling(true);setAssemblyStatus('');setAssemblyProgress(0);
    try{
      const blob=await assembleVideo({clips:clips.map(file=>({file,duration:120})),audio:soundtrack,transitionSeconds:crossfade,soundtrackVolume,aspectRatio,onProgress:setAssemblyProgress});
      setAssemblyExtension(blob.type.includes('mp4')?'mp4':'webm');setAssembledUrl(URL.createObjectURL(blob));setAssemblyStatus('Your video is ready to download.');
    }catch(e){setAssemblyStatus(e instanceof Error?e.message:'Video export failed. Try again.');}
    finally{setAssembling(false);}
  };
  const addPreviewToEditor=async()=>{
    if(!videoUrl||busy||clips.length>=12)return;
    try{
      const blob=await(await fetch(videoUrl)).blob();
      setClips(old=>[...old,new File([blob],'BrandNMotion-preview.'+videoExtension,{type:blob.type})]);
      setAssemblyStatus('Your motion preview was added to the clip list.');go('edit');
    }catch{setRenderError('Could not add the preview. Download it, then add the file in the editor.');}
  };
  const chooseFiles=(e:ChangeEvent<HTMLInputElement>)=>{
    const next=Array.from(e.target.files||[]).filter(f=>f.type.startsWith('video/'));
    setClips(old=>[...old,...next].slice(0,12));e.target.value='';
    setAssemblyStatus(!next.length?'Choose a video file supported by your browser.':clips.length+next.length>12?'Only 12 clips fit in the editor. Extra clips were not added.':'');
  };
  const switchClip=(i:number,delta:number)=>setClips(old=>{const next=[...old];const j=i+delta;if(j>=0&&j<next.length)[next[i],next[j]]=[next[j],next[i]];return next;});
  const formatField=<div className="field"><label htmlFor="aspect">Video shape</label><select id="aspect" value={aspectRatio} disabled={busy} onChange={e=>update({aspectRatio:e.target.value})}>{formats.map(f=><option key={f.value} value={f.value}>{f.label} — {f.desc}</option>)}</select></div>;
  const lengthField=<div className="field"><label htmlFor="duration">Video length</label><select id="duration" value={duration} disabled={busy} onChange={e=>invalidatePlan({duration:Number(e.target.value)})}>{[5,10,15,20,30,40].map(n=><option key={n} value={n}>{n} seconds</option>)}</select></div>;

  return <div className="studio">
    <header className="studio-header"><div className="brand-mark"><Film size={23} aria-hidden="true"/></div><div><h1>BrandNMotion</h1><p>Director Pro</p></div><span className="free-pill"><LockKeyhole size={14} aria-hidden="true"/> $0 mode</span></header>
    <div className="studio-layout">
      <aside className="studio-nav">
        <nav aria-label="Production stages">{steps.map((s,i)=><button type="button" key={s.id} disabled={busy} aria-current={stage===s.id?'step':undefined} className={'step '+(stage===s.id?'current':'')} onClick={()=>go(s.id)}><span className="step-icon">{i+1}</span><span>{s.title}</span>{stage===s.id&&<span className="current-dot" aria-hidden="true"/>}</button>)}</nav>
        <div className="project-info"><span className="eyebrow">Your project</span><strong>{choice.title}</strong><span>{duration}s · {formats.find(f=>f.value===aspectRatio)?.label}</span>{shotPlan&&<span className="project-ready"><Check size={15}/> {shotPlan.shots.length} shots {planStale?'in previous plan':'planned'}</span>}<p className="save-note" role="status">{saveState==='saved'?'Draft saved on this device':'Device saving unavailable — download your plan'}</p></div>
        <button type="button" className="edit-shortcut" disabled={busy} onClick={()=>go('edit')}><FolderOpen size={18}/> I already have clips <ArrowRight size={16}/></button>
      </aside>
      <main className="stage-content" aria-label={steps.find(s=>s.id===stage)?.title}>
        {stage==='idea'&&<>
          <div className="stage-heading"><h2 ref={heading} tabIndex={-1}>What do you want to make?</h2><p>Choose a video type, describe your idea, and we'll turn it into a shot plan.</p></div>
          <fieldset className="choice-grid"><legend className="sr-only">What do you want to create?</legend>{choices.map(item=><label className={'choice '+(workflow===item.id?'chosen':'')} key={item.id}><input type="radio" name="workflow" value={item.id} checked={workflow===item.id} onChange={()=>invalidatePlan({workflow:item.id})}/><item.icon size={23} aria-hidden="true"/><strong>{item.title}</strong><small>{item.description}</small>{workflow===item.id&&<Check className="choice-check" size={16} aria-hidden="true"/>}</label>)}</fieldset>
          <section className="panel idea-panel" aria-labelledby="idea-question"><div className="field"><label id="idea-question" htmlFor="brief">{choice.question}</label><p className="hint" id="brief-hint">{choice.hint}</p><textarea id="brief" aria-label="Production brief" aria-describedby="brief-hint" rows={5} maxLength={3000} value={prompt} placeholder="Describe your idea in your own words..." onChange={e=>invalidatePlan({prompt:e.target.value})}/></div>
            <div className="examples"><span>Need an idea? {prompt.trim()?'Add an example:':'Use an example:'}</span>{choice.examples.map(example=><button type="button" key={example} onClick={()=>invalidatePlan({prompt:(prompt.trim()?prompt.trim()+'\n'+example:example).slice(0,3000)})}>{example} <Plus size={14} aria-hidden="true"/></button>)}</div>
            <div className="two-fields">{lengthField}{formatField}</div>
            <Disclosure title="Add a location (optional)" open={address.trim()||locationNotes.trim()?true:undefined}><div className="field"><label htmlFor="scene-address">Where is it happening?</label><input id="scene-address" value={address} maxLength={300} placeholder="e.g. Fort Worth, Texas" onChange={e=>invalidatePlan({address:e.target.value})}/>{address.trim()&&<a className="small-link" href={'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:address.trim()})} target="_blank" rel="noreferrer"><MapPin size={16}/> View this location on Google Maps</a>}<p className="hint">The place you enter is used as written, not automatically verified. Maps lookup is off in $0 mode.</p></div><div className="field"><label htmlFor="location-notes">What should this place look like?</label><textarea id="location-notes" rows={2} value={locationNotes} maxLength={700} placeholder="e.g. Sunset, busy street, glowing signs" onChange={e=>invalidatePlan({locationNotes:e.target.value})}/></div></Disclosure>
            {error&&<p role="alert" className="error">{error}</p>}
            <button className="primary" disabled={!sceneBrief.trim()} onClick={makePlan}>{shotPlan?'Replace with updated shot plan':'Make my shot plan'} <ArrowRight size={20} aria-hidden="true"/></button>
            {shotPlan&&<><p className="hint">Replacing the plan resets its shot edits. Open or download the existing plan to keep them.</p><button className="secondary" onClick={()=>go('plan')}>Open my existing shot plan</button></>}
          </section>
        </>}
        {stage==='plan'&&<>
          <div className="stage-heading"><h2 ref={heading} tabIndex={-1}>Your shot plan</h2><p>See the shots in order. Change the instructions if you want something different.</p></div>
          {!shotPlan?<div className="panel empty"><Clapperboard size={34}/><h3>Start with your idea</h3><p>Tell us what you're making first. Your shot plan will appear here.</p><button className="primary" onClick={()=>go('idea')}>Add your idea <ArrowRight size={20}/></button></div>:<>
            {planStale&&<div className="panel notice"><div><strong>Your idea has changed.</strong><p>Your previous shot plan and edits are still here. Return to your idea to replace it when you are ready.</p><button className="small-link" onClick={()=>go('idea')}>Review updated idea</button></div></div>}<section className="panel plan-summary"><div><span className="eyebrow">{planStale?"Previous plan":choice.title}</span><h3>{shotPlan.totalSeconds}-second video</h3><p>{shotPlan.shots.length} shots · {formats.find(f=>f.value===aspectRatio)?.label}</p></div><button className="text-button" onClick={()=>downloadText('BrandNMotion-shot-plan.json',JSON.stringify(shotPlan,null,2),'application/json')}><Download size={18}/> Download shot plan</button></section>
            <section className="panel shot-board" aria-label="Shot list"><div className="shot-list">{shotPlan.shots.map((shot,i)=><button key={shot.id} className={'shot-card '+(activeShot===i?'selected':'')} aria-pressed={activeShot===i} onClick={()=>update({activeShot:i})}><span className="shot-number">{String(i+1).padStart(2,'0')}</span><span><strong>{cameraLabels[i]||shot.title}</strong><small>{shot.beat||shot.title}</small></span><span className="shot-time">{shot.seconds}s</span></button>)}</div>
            {selectedShot&&<div className="shot-detail"><h3>Shot {activeShot+1}: {cameraLabels[activeShot]||selectedShot.title}</h3><p className="hint">{selectedShot.beat||selectedShot.camera}</p><div className="field"><label htmlFor="shot-prompt">Edit the shot instructions</label><textarea id="shot-prompt" rows={7} maxLength={5000} value={selectedShot.prompt} onChange={e=>update({result:'',shotPlan:{...shotPlan,shots:shotPlan.shots.map((s,i)=>i===activeShot?{...s,prompt:e.target.value}:s)}})}/></div><Disclosure title="Camera, sound & consistency"><p><strong>Camera:</strong> {selectedShot.camera}</p><p><strong>Sound:</strong> {selectedShot.sound}</p><p>{shotPlan.continuity}</p></Disclosure></div>}
            </section>
            <div className="panel"><Disclosure title="Full creative treatment (optional)" open={result?true:undefined}><p className="hint">Open a text version of your directions to copy or export. This is local planning, not content generated by an AI provider.</p><button className="secondary" onClick={makeTreatment}>{result?'Update creative treatment':'Write creative treatment'}</button>{result&&<><pre className="treatment">{result}</pre><button className="text-button" onClick={()=>downloadText('BrandNMotion-treatment.txt',result)}><Download size={17}/> Download treatment</button></>}</Disclosure></div>
            <div className="action-row"><button className="secondary" onClick={()=>go('idea')}><ArrowLeft size={18}/> Edit idea</button><button className="primary" onClick={()=>go('preview')}>Continue to preview <ArrowRight size={20}/></button></div>
            <p className="hint">This is a local shot plan, not AI-generated footage. Paid cinematic generators remain off.</p>
          </>}
        </>}
        {stage==='preview'&&<>
          <div className="stage-heading"><h2 ref={heading} tabIndex={-1}>Preview your video</h2><p>Create a simple motion-graphics preview with your idea and an optional photo. It won’t generate realistic scenes or animate characters.</p></div>
          <section className="panel"><div className="panel-title"><h3>Use a photo (optional)</h3><span className="free-label">Free</span></div>
            <label htmlFor="reference" className={'upload-box '+(reference?'has-file':'')}><Image size={28} aria-hidden="true"/><strong>{reference?reference.name:'Choose a photo'}</strong><span>{reference?'Tap to choose a different photo':'Use a picture from your device'}</span><input id="reference" aria-label="Choose a photo" type="file" accept="image/*" disabled={busy} onChange={e=>chooseReference(e.target.files?.[0]||null)}/></label>
            {referenceUrl&&<div className="reference-preview"><img src={referenceUrl} alt="Your reference photo"/><button className="text-button" disabled={busy} onClick={()=>chooseReference(null)}><X size={16}/> Remove photo</button></div>}
            <div className="two-fields">{lengthField}{formatField}</div>
            {!prompt.trim()&&<p className="hint">No idea entered yet. The preview will use the studio's default text. <button className="small-link" onClick={()=>go('idea')} disabled={busy}>Add your idea</button></p>}
            <button className="primary" disabled={busy} onClick={makePreview}>{rendering?'Creating preview...':'Create free motion preview'} <Video size={19}/></button>
            {rendering&&<Progress label="Creating preview" value={progress}/>}
            {renderError&&<p role="alert" className="error">{renderError}</p>}
            {videoUrl&&<div className="video-result"><video controls playsInline src={videoUrl} aria-label="Your motion preview"/><a className="secondary" href={videoUrl} download={'BrandNMotion-preview.'+videoExtension}><Download size={18}/> Download preview</a><button className="primary" disabled={busy||clips.length>=12} onClick={addPreviewToEditor}>Add preview to editor <ArrowRight size={19}/></button>{clips.length>=12&&<p className="hint">Your editor already contains 12 clips. Remove one to make room.</p>}</div>}
          </section>
          <div className="panel notice"><LockKeyhole size={21}/><div><strong>AI footage is off in $0 mode.</strong><p>Kling is your default, with Veo and Runway available in the provider configuration for a future paid release. You can still plan shots, preview photos, and edit your own clips without paid provider calls.</p></div></div>
          <div className="action-row"><button className="secondary" disabled={busy} onClick={()=>go('plan')}><ArrowLeft size={18}/> Shot plan</button><button className="primary" disabled={busy} onClick={()=>go('edit')}>Edit my clips <ArrowRight size={20}/></button></div>
        </>}
        {stage==='edit'&&<>
          <div className="stage-heading"><h2 ref={heading} tabIndex={-1}>Edit & export</h2><p>Put your video clips in order, add music if you want, and download one finished video.</p></div>
          <section className="panel" aria-label="Video sequence editor"><div className="panel-title"><h3>Your video clips</h3><span className="count">{clips.length}/12</span></div>
            <label className={'upload-box '+(busy||clips.length>=12?'disabled':'')} htmlFor="clips"><Film size={28} aria-hidden="true"/><strong>{clips.length?'Add more clips':'Choose video clips'}</strong><span>Up to 12 clips from your device</span><input id="clips" aria-label="Video clips" type="file" multiple accept="video/*" disabled={busy||clips.length>=12} onChange={chooseFiles}/></label>
            {clips.length>0&&<ol className="clip-list">{clips.map((file,i)=><li key={i}><span className="clip-index">{i+1}</span><span className="clip-name">{file.name}</span><button className="icon-button" aria-label={'Move clip '+(i+1)+' earlier'} disabled={busy||i===0} onClick={()=>switchClip(i,-1)}>↑</button><button className="icon-button" aria-label={'Move clip '+(i+1)+' later'} disabled={busy||i===clips.length-1} onClick={()=>switchClip(i,1)}>↓</button><button className="icon-button" aria-label={'Remove clip '+(i+1)} disabled={busy} onClick={()=>setClips(old=>old.filter((_,j)=>j!==i))}><X size={17}/></button></li>)}</ol>}
            <div className="field"><label htmlFor="soundtrack">Add music or audio (optional)</label><input type="file" id="soundtrack" aria-label="Soundtrack" accept="audio/*" disabled={busy} onChange={e=>setSoundtrack(e.target.files?.[0]||null)}/>{soundtrack&&<button className="text-button" disabled={busy} onClick={()=>{setSoundtrack(null);const input=document.getElementById('soundtrack') as HTMLInputElement|null;if(input)input.value='';}}><X size={16}/> Remove audio</button>}</div>
            {formatField}
            <Disclosure title="Video finishing options"><div className="field"><label htmlFor="crossfade">Blend between clips: {crossfade.toFixed(1)} seconds</label><input id="crossfade" type="range" min="0" max="1" step="0.1" value={crossfade} disabled={busy} onChange={e=>setCrossfade(Number(e.target.value))}/><p className="hint">Set to 0 for a straight cut.</p></div><div className="field"><label htmlFor="soundtrack-volume">Music volume: {Math.round(soundtrackVolume*100)}%</label><input id="soundtrack-volume" type="range" min="0" max="2" step="0.1" value={soundtrackVolume} disabled={busy||!soundtrack} onChange={e=>setSoundtrackVolume(Number(e.target.value))}/><p className="hint">Video clips keep their original audio. Add a soundtrack to adjust its volume.</p></div></Disclosure>
            <button className="primary" disabled={busy||!clips.length} onClick={exportSequence}>{assembling?'Exporting...':'Export finished video'} <Download size={20}/></button>
            {!clips.length&&<p className="hint">Add at least one clip to start exporting.</p>}
            {assembling&&<Progress label="Exporting video" value={assemblyProgress}/>}
            {assemblyStatus&&<p role="status" className="status-message">{assemblyStatus}</p>}
            {assembledUrl&&<div className="video-result"><video src={assembledUrl} controls playsInline aria-label="Your finished video"/><a className="primary" href={assembledUrl} download={'BrandNMotion-sequence.'+assemblyExtension}><Download size={20}/> Download finished video ({assemblyExtension.toUpperCase()})</a></div>}
            <p className="hint">Files are processed on your device. Choose a supported browser for MP4 or WebM export; uploads are not kept after reload.</p>
          </section>
          <button className="secondary" disabled={busy} onClick={()=>go('preview')}><ArrowLeft size={18}/> Back to preview</button>
        </>}
        {legacy&&<div className="panel legacy"><Disclosure title="Previous production & saved jobs"><p className="hint">External generation is paused in $0 mode. Your previous job information is preserved.</p><button className="text-button" onClick={()=>downloadText('BrandNMotion-production-backup.json',JSON.stringify(legacy,null,2),'application/json')}><Download size={18}/> Download progress backup</button>{legacy.production.finished&&<button className="text-button" disabled={busy} onClick={()=>{setAssemblyStatus('Select downloaded clips from your device; direct provider downloads are disabled.');go('edit');}}>Open editor for saved clips</button>}<ol>{legacy.production.shots.map(s=><li key={s.id}>Shot {s.id}: {s.status} {s.videoUrl&&/^https:\/\//.test(s.videoUrl)&&<a href={s.videoUrl} target="_blank" rel="noreferrer">Download clip</a>} {s.error&&<span role="alert">{s.error}</span>}</li>)}</ol></Disclosure></div>}
        <p className="device-save">{saveState==='saved'?'Your text and shot plan are saved on this device.':'Saving on this device is unavailable. Download your shot plan to keep it.'} Media files are not stored.</p>
      </main>
    </div>
  </div>;
}
