import {timestampedAssembly} from "./timestampedAssembly";
import {muxSilentStoryboard} from "./muxStoryboard";
import {canvasSize,videoMime} from "./mediaFormat";
import {ASSEMBLY_TOLERANCE,startRecorder,verifyVideoFile,verifyPlayableVideo,verifyAudioTrack} from "./videoTiming";
export type Clip = { file: File; duration: number };
export type EditOptions = { clips: Clip[]; audio?: File | null; transitionSeconds?: number; soundtrackVolume?: number; aspectRatio?:string; onProgress?: (percent: number) => void };
export async function assembleVideo({ clips, audio, transitionSeconds = 0.5, soundtrackVolume = 1, aspectRatio="16:9", onProgress }: EditOptions): Promise<Blob> {
  if (!clips.length || clips.length > 12) throw Error("Add 1 to 12 clips.");
  if (!HTMLCanvasElement.prototype.captureStream || typeof MediaRecorder === "undefined") throw Error("This browser cannot export video.");
  const mimeType = videoMime(true);
  if (!mimeType) throw Error("MP4 or WebM recording is not supported in this browser.");
  const urls: string[] = [];
  const elements: HTMLVideoElement[] = [];
  let audioElement: HTMLAudioElement | undefined;
  let audioContext: AudioContext | undefined;
  const clipGains:GainNode[]=[];
  let recorder: MediaRecorder | undefined;
  let frame = 0;
  let stream: MediaStream | undefined;
  try {
    // Initialize audio while the export button's user gesture is still active (important on iOS).
    audioContext = new AudioContext();
    await audioContext.resume();
    for (const clip of clips) {
      if (!clip.file.type.startsWith("video/")) throw Error("Only video files can be added as clips.");
      const url = URL.createObjectURL(clip.file); urls.push(url);
      const video = document.createElement("video");
      video.src = url; video.muted = false; video.playsInline = true; video.preload = "auto";
      await new Promise<void>((resolve, reject) => {
        const timer=setTimeout(()=>reject(Error("Timed out loading "+clip.file.name)),15000);
        video.onloadedmetadata = () => {clearTimeout(timer);resolve();};
        video.onerror = () => {clearTimeout(timer);reject(Error("Cannot decode " + clip.file.name));};
        video.load();
      });
      if (!Number.isFinite(video.duration) || video.duration <= 0) throw Error("Invalid duration for " + clip.file.name);
      elements.push(video);
    }
    const durations = clips.map((clip, i) => Math.min(elements[i].duration, Math.max(0.5, clip.duration || elements[i].duration)));
    const overlap = Math.max(0, Math.min(1, transitionSeconds, ...durations.map(d=>d/2)));
    const starts = durations.map((_, i) => durations.slice(0, i).reduce((a,b)=>a+b,0) - overlap*i);
    const total = starts[starts.length - 1] + durations[durations.length - 1];
    // A complete storyboard preview already has its exact video timestamps. Do not re-record it.
    if(clips.length===1){
      try{
        const direct=await muxSilentStoryboard(clips[0],audio,soundtrackVolume,aspectRatio,audioContext,onProgress);
        if(direct)return direct;
      }catch(error){console.warn("Direct storyboard soundtrack export unavailable; using sequence recorder.",error);onProgress?.(0);}
    }
    // Prefer a deterministic render; audio/video playback startup can be seconds late for real clips.
    try{
      const timestamped=await timestampedAssembly(clips,durations,starts,overlap,total,aspectRatio,audio,soundtrackVolume,audioContext,onProgress);
      if(timestamped)return timestamped;
    }catch(error){console.warn("Timestamped clip export unavailable; using sequence recorder.",error);onProgress?.(0);}
    const canvas = document.createElement("canvas"); [canvas.width,canvas.height] = canvasSize(aspectRatio);
    const ctx = canvas.getContext("2d"); if (!ctx) throw Error("Canvas unavailable.");
    stream = canvas.captureStream(30);
    const destination = audioContext.createMediaStreamDestination();
    for (const video of elements) {
      const source=audioContext.createMediaElementSource(video);
      const gain=audioContext.createGain();gain.gain.value=0;
      source.connect(gain);gain.connect(destination);clipGains.push(gain);
    }
    if (audio) {
      if (!audio.type.startsWith("audio/")) throw Error("Soundtrack must be an audio file.");
      audioElement = document.createElement("audio");
      const audioUrl = URL.createObjectURL(audio); urls.push(audioUrl); audioElement.src = audioUrl;
      audioElement.preload = "auto";
      const source = audioContext.createMediaElementSource(audioElement);
      const gain = audioContext.createGain();
      gain.gain.value = Math.max(0, Math.min(2, soundtrackVolume));
      source.connect(gain);gain.connect(destination);
    }
    stream.addTrack(destination.stream.getAudioTracks()[0]);
    const chunks: BlobPart[] = [];
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
    const result = new Promise<Blob>((resolve, reject) => {
      recorder!.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder!.onerror = () => reject(Error("MediaRecorder failed."));
      recorder!.onstop = () => chunks.length ? resolve(new Blob(chunks, { type: mimeType })) : reject(Error("Empty export."));
    });
    // Start encoding before the clip clock; asynchronous recorder startup must not cut off content.
    void result.catch(()=>{});
    ctx.fillStyle="#000";ctx.fillRect(0,0,canvas.width,canvas.height);
    await startRecorder(recorder);
    clipGains[0].gain.value=1;
    await elements[0].play();
    if(audioElement)await audioElement.play();
    const origin=performance.now();
    await new Promise<void>((resolve, reject) => {
      let previous = 0;
      const tick = () => {
        const t = Math.min(total, (performance.now() - origin) / 1000);
        const active = starts.findLastIndex(start => start <= t);
        const index = Math.max(0, Math.min(elements.length - 1, active));
        if (index !== previous) {
          previous = index;
          elements[index].currentTime = Math.max(0, t - starts[index]);
          void elements[index].play().catch(()=>reject(new Error("A video clip could not play. Keep this tab open and retry.")));
        }
        const fade=index>0&&overlap>0?Math.max(0,Math.min(1,(t-starts[index])/overlap)):1;
        clipGains.forEach((gain,i)=>{
          gain.gain.value=i===index?fade:i===index-1?1-fade:0;
          if(i<index && (i!==index-1 || fade>=1))elements[i].pause();
        });
        const draw = (v: HTMLVideoElement, alpha: number) => {
          if (v.readyState < 2) return;
          ctx.globalAlpha = alpha;
          const scale = Math.max(canvas.width / v.videoWidth, canvas.height / v.videoHeight);
          const w = v.videoWidth * scale, h = v.videoHeight * scale;
          ctx.drawImage(v, (canvas.width - w)/2, (canvas.height - h)/2, w, h);
          ctx.globalAlpha = 1;
        };
        ctx.fillStyle = "#000"; ctx.fillRect(0,0,canvas.width,canvas.height);
        if (index > 0 && overlap > 0 && t < starts[index] + overlap) {
          draw(elements[index-1], 1);
          draw(elements[index], Math.max(0, Math.min(1,(t-starts[index])/overlap)));
        } else draw(elements[index], 1);
        onProgress?.(Math.round(t / total * 100));
        if (t >= total) { resolve(); return; }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      recorder!.addEventListener("error", () => reject(Error("Video encoder error.")), { once: true });
    });
    recorder.stop();
    const blob = await result;
    await verifyVideoFile(blob,total,ASSEMBLY_TOLERANCE);
    await verifyPlayableVideo(blob,total,ASSEMBLY_TOLERANCE);
    if(audio)await verifyAudioTrack(blob,total,ASSEMBLY_TOLERANCE);
    onProgress?.(100);
    return blob;
  } finally {
    cancelAnimationFrame(frame);
    elements.forEach(v => { v.pause(); v.removeAttribute("src"); v.load(); });
    audioElement?.pause();
    if (recorder && recorder.state !== "inactive") recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    await audioContext?.close().catch(() => {});
    urls.forEach(url => URL.revokeObjectURL(url));
  }
}
