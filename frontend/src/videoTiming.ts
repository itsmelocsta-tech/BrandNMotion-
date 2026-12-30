/** Deterministic timeline + local file verification. No network or provider API. */
export const PREVIEW_FPS = 30;
export const PREVIEW_TOLERANCE = 0.1;
export const ASSEMBLY_TOLERANCE = 0.5;

export function previewTimeline(seconds: number, fps = PREVIEW_FPS) {
  if(!Number.isFinite(seconds)||seconds<1||seconds>40)throw new Error("Choose a video length between 1 and 40 seconds.");
  if(!Number.isInteger(fps)||fps<1||fps>60)throw new Error("Invalid video frame rate.");
  const frames=Math.max(1,Math.round(seconds*fps));
  return {frames, frameDuration:seconds/frames};
}
export function verifyDuration(actual: number, expected: number, tolerance: number) {
  if(!Number.isFinite(actual)||!Number.isFinite(expected)||expected<=0||actual<=0||Math.abs(actual-expected)>tolerance) {
    throw new Error("The video did not finish at the requested duration. Expected "+expected.toFixed(2)+"s, received "+actual.toFixed(2)+"s. Keep BrandNMotion open and retry, or use a current Safari or Chrome browser.");
  }
}

/** Inspect the locally generated video track's actual end timestamp, not just the requested length. */
export async function verifyVideoFile(blob: Blob, expected: number, tolerance: number) {
  if(blob.size<1000)throw new Error("The video export was empty. Please try again.");
  const {Input, BlobSource, MP4, WEBM}=await import("mediabunny");
  const input=new Input({formats:[MP4,WEBM],source:new BlobSource(blob)});
  try {
    const track=await input.getPrimaryVideoTrack();
    if(!track)throw new Error("The export does not contain a video track.");
    verifyDuration(await track.computeDuration(),expected,tolerance);
  } finally {input.dispose();}
}

/** Ensure a soundtrack export cannot pass verification if its audio track is missing. */
export async function verifyAudioTrack(blob: Blob, expected: number, tolerance: number) {
  const {Input,BlobSource,MP4,WEBM}=await import("mediabunny");
  const input=new Input({formats:[MP4,WEBM],source:new BlobSource(blob)});
  try{
    const track=await input.getPrimaryAudioTrack();
    if(!track)throw Error("Soundtrack track is missing.");
    verifyDuration(await track.computeDuration(),expected,tolerance);
  }finally{input.dispose();}
}

/** Validate browser playback, not merely container structure; Safari can reject a valid-looking file. */
export async function verifyPlayableVideo(blob: Blob, expected: number, tolerance: number) {
  const url=URL.createObjectURL(blob);
  const video=document.createElement("video");
  video.muted=true;video.playsInline=true;video.preload="metadata";
  try {
    await new Promise<void>((resolve,reject)=>{
      const cleanup=()=>{clearTimeout(timer);video.removeEventListener("loadedmetadata",ready);video.removeEventListener("error",failed);};
      const ready=()=>{cleanup();resolve();};
      const failed=()=>{cleanup();reject(new Error("The browser rejected the encoded video: "+(video.error?.message||video.error?.code||"unknown format")));};
      const timer=window.setTimeout(()=>{cleanup();reject(new Error("Video playback validation timed out."));},8000);
      video.addEventListener("loadedmetadata",ready,{once:true});video.addEventListener("error",failed,{once:true});
      video.src=url;video.load();
    });
    if(!video.videoWidth||!video.videoHeight)throw new Error("The exported video has no playable video dimensions.");
    verifyDuration(video.duration,expected,tolerance);
  } finally {video.removeAttribute("src");video.load();URL.revokeObjectURL(url);}
}

/** Retime a silent native recorder preview without re-encoding or changing its original pixels. */
export async function normalizeSilentPreview(blob: Blob, seconds: number) {
  const {Input,BlobSource,MP4,WEBM,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,EncodedVideoPacketSource,EncodedPacketSink}=await import("mediabunny");
  const input=new Input({formats:[MP4,WEBM],source:new BlobSource(blob)});
  try {
    const track=await input.getPrimaryVideoTrack();
    if(!track||await input.getPrimaryAudioTrack())throw new Error("Expected a silent motion preview.");
    const codec=await track.getCodec(), config=await track.getDecoderConfig();
    if(!codec||!config)throw new Error("The recorded preview has an unsupported video codec.");
    const start=await track.getFirstTimestamp(), end=await track.computeDuration();
    const scale=seconds/(end-start);
    if(!Number.isFinite(scale)||scale<0.65||scale>1.65)throw new Error("The browser lost too many frames. Please retry.");
    const format=blob.type.startsWith("video/mp4")?new Mp4OutputFormat({fastStart:false}):new WebMOutputFormat();
    const target=new BufferTarget();const output=new Output({target,format});
    const source=new EncodedVideoPacketSource(codec);output.addVideoTrack(source);
    try {
      await output.start();
      let first=true;
      for await(const packet of new EncodedPacketSink(track).packets()){
        await source.add(packet.clone({timestamp:(packet.timestamp-start)*scale,duration:packet.duration*scale}),first?{decoderConfig:config}:undefined);
        first=false;
      }
      await output.finalize();
      if(!target.buffer)throw new Error("Could not prepare the corrected video.");
      const normalized=new Blob([target.buffer],{type:format.mimeType});
      await verifyVideoFile(normalized,seconds,PREVIEW_TOLERANCE);
      await verifyPlayableVideo(normalized,seconds,PREVIEW_TOLERANCE);
      return normalized;
    }catch(error){if(output.state!=="finalized"&&output.state!=="canceled")await output.cancel().catch(()=>{});throw error;}
  }finally{input.dispose();}
}

/** Wait for MediaRecorder to actually start, including Safari's asynchronous initialization. */
export function startRecorder(recorder: MediaRecorder, timeslice=250): Promise<void> {
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{
      clearTimeout(timer);
      recorder.removeEventListener("start",started);
      recorder.removeEventListener("error",failed);
    };
    const started=()=>{cleanup();resolve();};
    const failed=()=>{cleanup();reject(new Error("Video encoder could not start."));};
    const timer=window.setTimeout(()=>{cleanup();reject(new Error("Video encoder startup timed out. Try again."));},10000);
    recorder.addEventListener("start",started,{once:true});
    recorder.addEventListener("error",failed,{once:true});
    try{recorder.start(timeslice);}catch(error){cleanup();reject(error);}
  });
}
