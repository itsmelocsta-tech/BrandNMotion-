export function videoMime(audio=false) {
  const candidates=audio?["video/mp4;codecs=avc1.42001f,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"]:["video/mp4;codecs=avc1.42001f","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"];
  return candidates.find(type=>MediaRecorder.isTypeSupported(type));
}
export function canvasSize(aspectRatio:string) {
  return aspectRatio==="9:16"?[720,1280]:aspectRatio==="1:1"?[720,720]:[1280,720];
}
