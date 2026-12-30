import {canvasSize,videoMime} from "./mediaFormat";
import {previewTimeline,PREVIEW_FPS,PREVIEW_TOLERANCE,startRecorder,verifyVideoFile,verifyPlayableVideo,normalizeSilentPreview} from "./videoTiming";
import {segmentAt, type PreviewSegment} from "./storyboardPreview";
export type RenderOptions = { segments?:PreviewSegment[]; prompt: string; duration?: number; aspectRatio?:string; reference?:File|null; onProgress?: (value: number) => void };

export async function renderVideo({ prompt, duration = 12, aspectRatio="16:9", reference, segments, onProgress }: RenderOptions): Promise<Blob> {
  const timeline=previewTimeline(duration);
  if(segments?.length&&Math.abs(segments.reduce((n,s)=>n+s.seconds,0)-duration)>0.001)throw new Error("Storyboard runtime does not match preview length.");
  const canvas = document.createElement("canvas");
  [canvas.width,canvas.height] = canvasSize(aspectRatio);
  let photo:ImageBitmap|undefined;
  if(reference){if(!reference.type.startsWith("image/"))throw Error("Choose a valid image.");photo=await createImageBitmap(reference);}
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to initialize video canvas.");
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const captions = [words.slice(0, 7).join(" "), words.slice(7, 15).join(" "), words.slice(15, 23).join(" ")].filter(Boolean);
  if (!captions.length) captions.push("BrandNMotion Studio");
  const draw = (elapsed: number) => {
    const t = Math.min(1, elapsed / (duration * 1000));
    const shot=segments?.length?segmentAt(segments,elapsed/1000):undefined;
    const local=shot?shot.elapsed/shot.segment.seconds:t;
    const w = canvas.width, h = canvas.height;
    const hue = shot?(242+shot.index*29)%360:(215 + 110 * t) % 360;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "hsl(" + hue + ",65%,8%)");
    bg.addColorStop(1, "hsl(" + ((hue + 75) % 360) + ",70%,23%)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if(photo){
      const factor=shot?.segment.motion==="close"?1.22:shot?.segment.motion==="medium"?1.08:1;
      const scale=Math.max(w/photo.width,h/photo.height)*factor*(1+0.08*local);
      const iw=photo.width*scale, ih=photo.height*scale;
      ctx.drawImage(photo,(w-iw)/2,(h-ih)/2,iw,ih);
      ctx.fillStyle="rgba(0,0,0,.35)";ctx.fillRect(0,0,w,h);
    }
    for (let i = 0; !photo && i < 28; i++) {
      const a = i * 2.399 + elapsed * 0.00016;
      const radius = (80 + i * 23 + elapsed * 0.012) % 850;
      const x = w / 2 + Math.cos(a) * radius;
      const y = h / 2 + Math.sin(a) * radius * 0.57;
      ctx.beginPath();
      ctx.arc(x, y, 6 + (i % 6) * 7, 0, Math.PI * 2);
      ctx.fillStyle = "hsla(" + ((hue + i * 13) % 360) + ",95%,70%,0.28)";
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#67e8f9";
    ctx.shadowBlur = 22;
    ctx.font = "bold 70px sans-serif";
    ctx.fillText(shot?"SHOT "+String(shot.segment.id).padStart(2,"0")+" · "+shot.segment.seconds+"s":"BRANDNMOTION", w / 2, h*.17, w*.9);
    ctx.shadowBlur = 0;
    const scene = Math.min(captions.length - 1, Math.floor(t * captions.length));
    const caption = shot?shot.segment.text:captions[scene].toUpperCase();
    // Show the editable shot prompt itself. Break into readable lines instead of scaling a full paragraph.
    const wordsOnCard=caption.trim().split(/\s+/);
    const fontSize=shot?Math.round(Math.min(w*.055,h*.055,42)):46;
    ctx.font = "bold "+fontSize+"px sans-serif";
    const lines:string[]=[];let line="";
    for(const word of wordsOnCard){
      const next=line?line+" "+word:word;
      if(ctx.measureText(next).width>w*.82&&line){lines.push(line);line=word;}else line=next;
      if(lines.length>=5)break;
    }
    if(line&&lines.length<5)lines.push(line);
    if(shot && wordsOnCard.join(" ").length>lines.join(" ").length)lines[lines.length-1]=lines[lines.length-1].replace(/[., ]*$/,"")+"…";
    if(shot){ctx.fillStyle="rgba(0,0,0,.62)";ctx.fillRect(w*.055,h*.31,w*.89,h*.43);ctx.fillStyle="#fff";}
    lines.forEach((value,i)=>ctx.fillText(value,w/2,h*.38+i*fontSize*1.28,w*.82));
    if(shot?.segment.caption){ctx.fillStyle="#fff";ctx.font="bold "+Math.round(fontSize*.85)+"px sans-serif";ctx.fillText(shot.segment.caption,w/2,h*.8,w*.85);}
    ctx.fillStyle = "#a5f3fc";
    ctx.font = "26px sans-serif";
    ctx.fillText(shot?"STORYBOARD PREVIEW — NOT GENERATED FOOTAGE":"CINEMATIC MOTION PREVIEW", w / 2, h*.91, w*.9);
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(0, h - 9, w * t, 9);
  };
  try {
    // Generate timestamped frames instead of measuring encoder startup or wall-clock time.
    // Modern Safari and Chromium can create an exact-length file entirely on-device.
    if(typeof VideoEncoder!=="undefined" && typeof VideoFrame!=="undefined"){
      try {
      const {CanvasSource,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,Quality,getFirstEncodableVideoCodec}=await import("mediabunny");
      const quality=new Quality({bitrate:3_000_000});
      const codec=await getFirstEncodableVideoCodec(["avc","vp9","vp8"],{width:canvas.width,height:canvas.height,frameRate:PREVIEW_FPS,quality});
      if(codec){
        const format=codec==="avc"?new Mp4OutputFormat({fastStart:"in-memory"}):new WebMOutputFormat();
        const target=new BufferTarget();
        const output=new Output({format,target});
        const source=new CanvasSource(canvas,{codec,quality,keyFrameInterval:2,...(codec==="avc"?{fullCodecString:"avc1.42001f"}:{})});
        output.addVideoTrack(source,{frameRate:PREVIEW_FPS});
        try {
          await output.start();
          for(let frame=0;frame<timeline.frames;frame++){
            draw((frame===timeline.frames-1?duration:frame*timeline.frameDuration)*1000);
            await source.add(frame*timeline.frameDuration,timeline.frameDuration,{keyFrame:frame%(PREVIEW_FPS*2)===0});
            // Keep the UI responsive and bound encoding work rather than queuing every frame.
            if(frame%6===0){
              onProgress?.(Math.min(98,Math.round(100*(frame+1)/timeline.frames)));
              await new Promise<void>(resolve=>window.setTimeout(resolve,0));
            }
          }
          await output.finalize();
          if(!target.buffer)throw new Error("The video encoder returned no data.");
          const blob=new Blob([target.buffer],{type:format.mimeType});
          await verifyVideoFile(blob,duration,PREVIEW_TOLERANCE);
          await verifyPlayableVideo(blob,duration,PREVIEW_TOLERANCE);
          onProgress?.(100);
          return blob;
        } catch(error) {
          // Release failed encoders before falling back. Never return an unverified file.
          if(output.state!=="finalized"&&output.state!=="canceled")await output.cancel().catch(()=>{});
          throw error;
        }
      }
      }catch(error){console.warn("Timestamped preview not playable; using native recorder.",error);onProgress?.(0);}
    }
    // Compatibility path for browsers without WebCodecs. Verify the actual saved file.
    if(!HTMLCanvasElement.prototype.captureStream || typeof MediaRecorder==="undefined"){
      throw new Error("This browser cannot encode video. Try current Safari or Chrome.");
    }
    const mimeType=videoMime();
    if(!mimeType)throw new Error("This browser does not support MP4 or WebM recording.");
    const stream=canvas.captureStream(PREVIEW_FPS);
    let recorder:MediaRecorder|undefined;
    let frame=0;
    try {
      recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:3_000_000});
      const activeRecorder=recorder;
      const chunks:BlobPart[]=[];
      const result=new Promise<Blob>((resolve,reject)=>{
        activeRecorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
        activeRecorder.onerror=()=>reject(new Error("Video encoder failed."));
        activeRecorder.onstop=()=>chunks.length?resolve(new Blob(chunks,{type:mimeType})):reject(new Error("No video data was recorded."));
      });
      // Observe rejection even if starting/animation fails before we await the file.
      void result.catch(()=>{});
      draw(0);
      await startRecorder(activeRecorder);
      const started=performance.now();
      await new Promise<void>((resolve,reject)=>{
        const tick=()=>{
          if(activeRecorder.state==="inactive"){reject(new Error("Recording stopped unexpectedly."));return;}
          const elapsed=performance.now()-started;
          draw(elapsed);onProgress?.(Math.min(98,Math.round(elapsed/duration/10)));
          if(elapsed>=duration*1000){resolve();return;}
          frame=requestAnimationFrame(tick);
        };
        const timer=window.setTimeout(()=>reject(new Error("Video recording stalled. Keep this tab open and retry.")),duration*1000+15000);
        const failure=()=>reject(new Error("Video recording failed."));
        activeRecorder.addEventListener("error",failure,{once:true});
        void result.catch(reject);
        frame=requestAnimationFrame(tick);
        // Clean up timeout and listener when recording stops or errors.
        activeRecorder.addEventListener("stop",()=>{clearTimeout(timer);activeRecorder.removeEventListener("error",failure);},{once:true});
      });
      activeRecorder.stop();
      const blob=await result;
      let verified:Blob;
      try {
        await verifyVideoFile(blob,duration,PREVIEW_TOLERANCE);
        await verifyPlayableVideo(blob,duration,PREVIEW_TOLERANCE);
        verified=blob;
      }catch(error){
        console.warn("Native recorder duration requires normalization.",error);
        verified=await normalizeSilentPreview(blob,duration);
      }
      onProgress?.(100);
      return verified;
    } finally {
      cancelAnimationFrame(frame);
      if(recorder&&recorder.state!=="inactive")recorder.stop();
      stream.getTracks().forEach(track=>track.stop());
    }
  } finally {photo?.close();}
}
