import { useState } from "react";
import { renderVideo } from "./videoRenderer";
import { assembleVideo } from "./assembleVideo";
import { planShots, type ShotPlan, type Workflow } from "./shotPlanner";
import { type Production } from "./productionController";

type SceneLocation = { address: string; placeId: string; mapsUrl: string };
function restoreProduction(): { plan: ShotPlan; production: Production } | null {
  try {
    const data = JSON.parse(localStorage.getItem("bnm-production-v1") || "null");
    return data?.plan?.shots?.length && data?.production?.fingerprint ? data : null;
  } catch { return null; }
}
export default function App() {
  const [savedProduction] = useState(restoreProduction);
  const [address, setAddress] = useState("");
  const [locations, setLocations] = useState<SceneLocation[]>([]);
  const [location, setLocation] = useState<SceneLocation | null>(null);
  const locating = false;
  const [locationStatus, setLocationStatus] = useState("");
  const [locationNotes, setLocationNotes] = useState("");
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const lookupAddress = () => {
    const place=address.trim();
    if (!place) return;
    setLocation(null); setLocationConfirmed(false); setShotPlan(null);
    setLocations([{address:place,placeId:place,mapsUrl:'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:place})}]);
    setLocationStatus("Location supplied by you. Open the map link to verify it, then confirm below. No paid address lookup was made.");
  };
  const [prompt, setPrompt] = useState("");
  const [workflow, setWorkflow] = useState<Workflow>("broll");
  const sceneBrief = [location ? `Scene location supplied by creator: ${location.address}.` : "", locationNotes ? `Location appearance supplied by creator: ${locationNotes}.` : "", prompt].filter(Boolean).join("\n");

  const [shotPlan, setShotPlan] = useState<ShotPlan | null>(savedProduction?.plan || null);
  const [activeShot, setActiveShot] = useState(0);
  const [production] = useState<Production | null>(savedProduction?.production || null);
  const producing = false;


  const [result, setResult] = useState("");
  const loading = false;
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoExtension,setVideoExtension] = useState("webm");
  const [renderError, setRenderError] = useState("");
  const [cinematicStatus, setCinematicStatus] = useState(savedProduction ? "Saved production restored. External jobs are paused in $0 mode." : "");
  const cinematicBusy = false;
  const [clips, setClips] = useState<File[]>([]);
  const [soundtrack, setSoundtrack] = useState<File | null>(null);
  const [assembledUrl, setAssembledUrl] = useState("");
  const [assemblyExtension,setAssemblyExtension] = useState("webm");
  const [assemblyStatus, setAssemblyStatus] = useState("");
  const [assembling, setAssembling] = useState(false);
  const [assemblyProgress, setAssemblyProgress] = useState(0);
  const [crossfade, setCrossfade] = useState(0.5);
  const [soundtrackVolume, setSoundtrackVolume] = useState(1);


  const [aspectRatio, setAspectRatio] = useState(savedProduction?.production.aspectRatio || "16:9");
  const [duration,setDuration] = useState(30);
  const [reference,setReference] = useState<File|null>(null);
  const generateVideo = () => {
    try {
      const plan = planShots(sceneBrief.slice(0,3000),Math.ceil(duration/5),workflow,duration);
      setResult("LOCAL CREATIVE TREATMENT — offline planning, not a model-generated result\n\n"+plan.description+"\n\n"+plan.shots.map(shot=>shot.title+" ("+shot.seconds+"s)\n"+shot.prompt+"\nSound: "+shot.sound).join("\n\n"));
    } catch(e) {setResult(e instanceof Error?e.message:"Unable to plan treatment.");}
  };
  const makeVideo = async () => {
    setRendering(true);
    setRenderError("");
    setProgress(0);
    try {
      const blob = await renderVideo({ prompt: prompt || result || "BrandNMotion cinematic preview", duration, aspectRatio, reference, onProgress: setProgress });
      setVideoExtension(blob.type.includes("mp4")?"mp4":"webm");
      setVideoUrl(old => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
    } catch (error) {
      setRenderError(error instanceof Error ? error.message : "Rendering failed.");
    } finally {
      setRendering(false);
    }
  };

  const collectGeneratedClips = () => setAssemblyStatus("For $0 mode, select downloaded clips from your device below. Direct provider downloads are disabled.");
  const downloadProgress = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ plan: savedProduction?.plan, production }, null, 2)], {type:"application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = "BrandNMotion-production-backup.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportSequence = async () => {
    setAssembling(true); setAssemblyStatus(""); setAssemblyProgress(0);
    try {
      const blob = await assembleVideo({ clips: clips.map(file => ({ file, duration: 120 })), audio: soundtrack, transitionSeconds: crossfade, soundtrackVolume, aspectRatio, onProgress: setAssemblyProgress });
      setAssemblyExtension(blob.type.includes("mp4")?"mp4":"webm");
      setAssembledUrl(old => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
      setAssemblyStatus("Sequence exported successfully.");
    } catch (error) { setAssemblyStatus(error instanceof Error ? error.message : "Video assembly failed."); }
    finally { setAssembling(false); }
  };

  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl min-w-0 bg-zinc-900 rounded-3xl p-4 sm:p-8 shadow-2xl border border-zinc-800">
        <h1 className="text-3xl sm:text-5xl font-bold mb-6 text-center">
          BrandNMotion
        </h1>

        <p className="text-zinc-400 text-center mb-8">
          Director Pro · Plan, preview and edit for $0.
        </p>

        <nav aria-label="Production stages" className="flex flex-wrap gap-3 mb-6 text-sm text-cyan-300"><a href="#brief">01 Brief</a><a href="#direction">02 Direction</a><a href="#footage">03 Generate</a><a href="#edit">04 Assemble</a></nav><h2 id="brief" className="text-xl font-semibold mb-3">Tell your story</h2><label htmlFor="workflow" className="block mb-2">Production workflow</label><select id="workflow" value={workflow} disabled={producing || cinematicBusy || loading} onChange={e => { setWorkflow(e.target.value as Workflow); setShotPlan(null);setActiveShot(0);  }} className="w-full bg-zinc-800 p-3 rounded-lg mb-3"><option value="broll">B-roll</option><option value="commercial">Commercial</option><option value="music">Music video (supplied lyrics and mood)</option><option value="film">Script to video (scene planning)</option><option value="narration">Voiceover to video (supplied transcript)</option></select><textarea
          value={prompt}
          aria-label="Production brief" maxLength={3000} disabled={producing || cinematicBusy} onChange={(e) => { setPrompt(e.target.value); setShotPlan(null);setActiveShot(0);  }}
          placeholder="What are we creating? Describe the subject, action, mood and goal in your own words."
          className="w-full h-40 bg-zinc-800 text-white p-4 rounded-2xl outline-none border border-zinc-700"
        />

        <section className="mt-5 border border-zinc-700 rounded-xl p-4" aria-label="Scene location">
          <h2 className="text-xl font-semibold">Set your scene location</h2>
          <p className="text-sm text-zinc-400 mt-2">Enter a place and verify it using the Google Maps website if you want. No Maps API or billing is required.</p>
          <form onSubmit={e => { e.preventDefault(); void lookupAddress(); }}>
            <label htmlFor="scene-address" className="block mt-3">Scene address</label>
            <input id="scene-address" value={address} maxLength={300} disabled={locating || producing || cinematicBusy} placeholder="350 Fifth Avenue, New York, NY" className="w-full bg-zinc-800 p-3 rounded-lg mt-1" onChange={e => { setAddress(e.target.value); setLocation(null); setLocationConfirmed(false); setLocations([]); setShotPlan(null);setActiveShot(0);  }} />
            <button disabled={!address.trim() || locating || producing || cinematicBusy} className="mt-3 bg-cyan-500 text-black py-3 px-5 rounded-lg disabled:opacity-50">{locating ? "Finding address..." : "Use scene location"}</button>
          </form>
          <p role="status" className="mt-3 text-sm">{locationStatus}</p>
          {locations.map(item => <label key={item.placeId} className="block mt-3"><input type="radio" name="location" checked={location?.placeId === item.placeId} disabled={producing || cinematicBusy} onChange={() => { setLocation(item); setLocationConfirmed(false); setShotPlan(null);setActiveShot(0);  }} /> {item.address} (not automatically verified)</label>)}
          {location && <div className="mt-3"><a href={location.mapsUrl} target="_blank" rel="noreferrer" className="text-cyan-300 underline">Preview this place on Google Maps</a><label className="block mt-3"><input type="checkbox" checked={locationConfirmed} disabled={producing || cinematicBusy} onChange={e => { setLocationConfirmed(e.target.checked);  }} /> This is the scene location I want.</label></div>}
          <label htmlFor="location-notes" className="block mt-3">Visible location details</label>
          <textarea id="location-notes" value={locationNotes} maxLength={700} disabled={producing || cinematicBusy} placeholder="Describe the storefront, architecture, street atmosphere or landmarks to include." className="w-full bg-zinc-800 p-3 rounded-lg mt-1" onChange={e => { setLocationNotes(e.target.value); setShotPlan(null);setActiveShot(0);  }} />
          {location && <button className="mt-2 underline text-sm" disabled={producing || cinematicBusy} onClick={() => { setLocation(null); setLocations([]); setAddress(""); setLocationConfirmed(false); setShotPlan(null);setActiveShot(0);  }}>Remove scene location</button>}
        </section>
        <label htmlFor="duration" className="block mt-4">Target runtime</label><select id="duration" value={duration} onChange={e=>{setDuration(Number(e.target.value));setShotPlan(null);}} className="w-full bg-zinc-800 p-3 rounded-lg mt-1">{[5,10,15,20,30,40].map(n=><option key={n} value={n}>{n} seconds</option>)}</select>
        <section id="direction" className="mt-5 border border-zinc-700 rounded-xl p-4" aria-label="B-roll shot board">
          <h2 className="text-xl font-semibold">B-roll shot board</h2>
          <p className="text-zinc-400 text-sm mt-2">Turn one idea into a sequence with consistent characters, settings and camera direction. Planning does not generate paid footage.</p>
          <button className="w-full mt-3 bg-indigo-500 text-white py-3 rounded-lg font-bold disabled:opacity-50" disabled={(!prompt.trim() && !location) || (!!location && !locationConfirmed) || producing || cinematicBusy} onClick={() => { try { setShotPlan(planShots(sceneBrief.slice(0,3000), Math.ceil(duration/5), workflow,duration));  setActiveShot(0);  } catch (e) { setCinematicStatus(e instanceof Error ? e.message : "Planning failed"); } }}>Plan my shots · Free</button>
          {shotPlan && <div className="mt-4"><p className="text-sm">Continuity: {shotPlan.continuity}</p><p className="text-sm mt-2">Planned runtime: {shotPlan.totalSeconds} seconds</p><label className="block mt-3" htmlFor="shot-select">Select shot to edit</label><select id="shot-select" className="w-full bg-zinc-800 p-2 rounded-lg mt-1" value={activeShot} onChange={e => { setActiveShot(Number(e.target.value));  }}>{shotPlan.shots.map((shot,i) => <option value={i} key={shot.id}>{shot.title}: {shot.camera}</option>)}</select><label className="block mt-3" htmlFor="shot-prompt">Shot direction</label><textarea id="shot-prompt" maxLength={5000} disabled={producing || cinematicBusy} className="w-full h-48 bg-zinc-800 p-3 rounded-lg mt-2" value={shotPlan.shots[Math.min(activeShot,shotPlan.shots.length-1)].prompt} onChange={e => { setShotPlan({ ...shotPlan, shots: shotPlan.shots.map((shot, i) => i === activeShot ? {...shot, prompt: e.target.value} : shot) });  }} /></div>}
        </section>
        <button
          onClick={generateVideo}
          disabled={loading || !sceneBrief.trim()}
          className="w-full mt-6 bg-white text-black py-4 rounded-2xl font-bold hover:bg-zinc-300 transition"
        >
          {loading ? "Planning..." : "Write creative treatment"}
        </button>

        <label htmlFor="reference" className="block mt-5">Reference photo (optional, for motion preview)</label><input id="reference" type="file" accept="image/*" className="w-full mt-2" onChange={e=>setReference(e.target.files?.[0]||null)} disabled={rendering} />
        <button onClick={makeVideo} disabled={rendering} className="w-full mt-4 bg-cyan-500 text-black py-4 rounded-2xl font-bold disabled:opacity-50">
          {rendering ? `Rendering video... ${progress}%` : "Render animated video (local)"}
        </button>
        <p className="text-zinc-400 text-sm mt-2">Creates a downloadable motion-graphics preview using your selected runtime and optional photo. This is not AI-generated footage or character animation.</p>
        {renderError && <p role="alert" className="text-red-300 mt-3">{renderError}</p>}
        {videoUrl && <div className="mt-5"><video controls playsInline src={videoUrl} className="w-full rounded-xl" /><a href={videoUrl} download={videoUrl ? "BrandNMotion-preview."+videoExtension : "BrandNMotion-preview.webm"} className="block mt-3 text-cyan-300 underline">Download rendered video</a></div>}

        <div id="footage" className="mt-6 border border-zinc-700 rounded-2xl p-4">
          <h2 className="text-xl font-semibold">Generate your footage</h2>
          <p className="text-sm text-zinc-400 mt-2">Kling remains the default cinematic generator, with Veo and Runway as alternatives. All external AI generation is locked at $0. Export your directions, import footage you already have, or render a local preview.</p>
          <label className="block mt-3 text-sm" htmlFor="aspect">Aspect ratio</label>
          <select id="aspect" value={aspectRatio} disabled={rendering || assembling} onChange={event => setAspectRatio(event.target.value)} className="w-full bg-zinc-800 p-3 rounded-lg mt-1"><option value="16:9">Landscape 16:9</option><option value="9:16">Vertical 9:16</option><option value="1:1">Square 1:1</option></select>
          {shotPlan && <button className="mt-3 underline" onClick={()=>{ const url=URL.createObjectURL(new Blob([JSON.stringify(shotPlan,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="BrandNMotion-shot-plan.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Download shot plan</button>}
          {production && <button className="block mt-3 underline" onClick={downloadProgress}>Download progress backup</button>}
          {production?.finished && <button className="block mt-3 underline" onClick={collectGeneratedClips}>Load generated clips into editor</button>}
          {production && <ol className="mt-3 text-sm list-decimal ml-5">{production.shots.map(shot => <li key={shot.id}>Shot {shot.id}: {shot.status} {shot.videoUrl && /^https:\/\//.test(shot.videoUrl) && <a className="underline text-cyan-300" href={shot.videoUrl}>Download clip</a>} {shot.error && <span role="alert">{shot.error}</span>}</li>)}</ol>}
          {cinematicStatus && <p role="status" className="mt-3 text-sm">{cinematicStatus}</p>}
        </div>

        <section id="edit" className="mt-6 border border-zinc-700 rounded-2xl p-4" aria-label="Video sequence editor">
          <h2 className="text-xl font-semibold">Video sequence editor</h2>
          <p className="text-sm text-zinc-400 mt-2">Combine up to 12 downloaded video clips in order, blend scenes with half-second crossfades, add a soundtrack, and export an MP4 or WebM movie, depending on browser support. Works with your own clips or generated footage.</p>
          <label htmlFor="clips" className="block mt-4 text-sm">Video clips (selected order)</label>
          <input id="clips" aria-label="Video clips" type="file" accept="video/*" multiple className="w-full mt-2" onChange={event => setClips(Array.from(event.target.files || []).slice(0,12))} />
          {clips.length > 0 && <ol className="list-decimal ml-5 text-sm mt-2">{clips.map((file,i) => <li key={i}>{file.name}</li>)}</ol>}
          <label htmlFor="soundtrack" className="block mt-4 text-sm">Soundtrack (optional)</label>
          <input id="soundtrack" aria-label="Soundtrack" type="file" accept="audio/*" className="w-full mt-2" onChange={event => setSoundtrack(event.target.files?.[0] || null)} />
          <label htmlFor="crossfade" className="block mt-3 text-sm">Crossfade: {crossfade.toFixed(1)} seconds</label>
          <input id="crossfade" type="range" min="0" max="1" step="0.1" value={crossfade} onChange={e => setCrossfade(Number(e.target.value))} className="w-full" />
          <label htmlFor="soundtrack-volume" className="block mt-3 text-sm">Soundtrack volume: {Math.round(soundtrackVolume * 100)}%</label>
          <input id="soundtrack-volume" type="range" min="0" max="2" step="0.1" value={soundtrackVolume} onChange={e => setSoundtrackVolume(Number(e.target.value))} className="w-full" />
          <button onClick={exportSequence} disabled={assembling || !clips.length} className="w-full mt-4 bg-emerald-500 text-black py-4 rounded-xl font-bold disabled:opacity-50">{assembling ? `Exporting sequence ${assemblyProgress}%` : "Stitch clips and export movie"}</button>
          {assemblyStatus && <p role="status" className="text-sm mt-3">{assemblyStatus}</p>}
          {assembledUrl && <div className="mt-4"><video controls playsInline src={assembledUrl} className="w-full rounded-xl" /><a href={assembledUrl} download={"BrandNMotion-sequence."+assemblyExtension} className="block mt-2 underline text-cyan-300">Download stitched movie</a></div>}
        </section>

        {result && (
          <div className="mt-8 bg-zinc-800 p-6 rounded-2xl border border-zinc-700 whitespace-pre-wrap">
            {result}
          </div>
        )}
      </div>
    </div>
  );
}

//