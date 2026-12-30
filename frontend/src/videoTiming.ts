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
    throw new Error("The video did not finish at the requested duration. Keep BrandNMotion open and retry, or use a current Safari or Chrome browser.");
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
