import {canvasSize} from "./mediaFormat";
import {verifyVideoFile,verifyPlayableVideo,verifyAudioTrack,ASSEMBLY_TOLERANCE} from "./videoTiming";
import type {Clip} from "./assembleVideo";

/** Reuse existing encoded video packets and add a decoded user soundtrack without a real-time recording clock.
 * Only for a complete, silent, matching-aspect clip. Other clips retain the full sequence editor path.
 */
export async function muxSilentStoryboard(clip:Clip,audio:File|null|undefined,volume:number,aspectRatio:string,context:AudioContext,onProgress?:(n:number)=>void):Promise<Blob|null>{
  const {Input,BlobSource,MP4,WEBM,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,EncodedVideoPacketSource,EncodedPacketSink,AudioBufferSource,getFirstEncodableAudioCodec,Quality}=await import("mediabunny");
  const input=new Input({formats:[MP4,WEBM],source:new BlobSource(clip.file)});
  try{
    const track=await input.getPrimaryVideoTrack();
    if(!track||await input.getPrimaryAudioTrack())return null;
    const width=await track.getDisplayWidth(),height=await track.getDisplayHeight(),wanted=canvasSize(aspectRatio);
    if(width!==wanted[0]||height!==wanted[1])return null;
    const start=await track.getFirstTimestamp(),end=await track.computeDuration(),seconds=end-start;
    if(!Number.isFinite(seconds)||seconds<=0||seconds>40.01||Math.abs(start)>0.01||clip.duration<seconds-.1)return null;
    if(!audio){await verifyVideoFile(clip.file,seconds,.1);await verifyPlayableVideo(clip.file,seconds,.1);onProgress?.(100);return clip.file;}
    if(audio.size>40*1024*1024)return null;
    const codec=await track.getCodec(),config=await track.getDecoderConfig();if(!codec||!config)return null;
    const isMp4=clip.file.type.includes("mp4")||codec==="avc"||codec==="hevc";
    const format=isMp4?new Mp4OutputFormat({fastStart:"in-memory"}):new WebMOutputFormat();
    if(!format.getSupportedCodecs().includes(codec))return null;
    const decoded=await context.decodeAudioData(await audio.arrayBuffer());
    if(decoded.numberOfChannels<1||decoded.numberOfChannels>2)return null;
    const quality=new Quality({bitrate:128000});
    const audioCodec=await getFirstEncodableAudioCodec(isMp4?["aac"]:["opus"],{numberOfChannels:decoded.numberOfChannels,sampleRate:decoded.sampleRate,quality});
    if(!audioCodec)return null;
    // Match the existing video clock. Trim a longer track, fill the tail with silence for a shorter track.
    const length=Math.max(1,Math.round(seconds*decoded.sampleRate)),buffer=context.createBuffer(decoded.numberOfChannels,length,decoded.sampleRate);
    const gain=Math.max(0,Math.min(2,volume));
    for(let ch=0;ch<buffer.numberOfChannels;ch++){
      const from=decoded.getChannelData(ch),to=buffer.getChannelData(ch);
      for(let i=0;i<Math.min(from.length,length);i++)to[i]=Math.max(-1,Math.min(1,from[i]*gain));
    }
    const target=new BufferTarget(),output=new Output({format,target});
    const videoSource=new EncodedVideoPacketSource(codec),audioSource=new AudioBufferSource({codec:audioCodec,quality});
    output.addVideoTrack(videoSource);output.addAudioTrack(audioSource);
    try{
      await output.start();
      let first=true,lastProgress=0;
      // Add tracks concurrently to avoid mux interleave backpressure while one waits for the other.
      await Promise.all([
        (async()=>{for await(const packet of new EncodedPacketSink(track).packets()){
          await videoSource.add(packet,first?{decoderConfig:config}:undefined);first=false;
          const progress=Math.min(90,Math.round(90*packet.timestamp/seconds));if(progress>lastProgress+4){lastProgress=progress;onProgress?.(progress);}
        }videoSource.close();})(),
        (async()=>{await audioSource.add(buffer);audioSource.close();})()
      ]);
      await output.finalize();
      if(!target.buffer)throw Error("Soundtrack mux returned no video.");
      const blob=new Blob([target.buffer],{type:format.mimeType});
      await verifyVideoFile(blob,seconds,.1);
      await verifyPlayableVideo(blob,seconds,ASSEMBLY_TOLERANCE);
      await verifyAudioTrack(blob,seconds,ASSEMBLY_TOLERANCE);
      onProgress?.(100);return blob;
    }catch(error){if(output.state!=="finalized"&&output.state!=="canceled")await output.cancel().catch(()=>{});throw error;}
  }finally{input.dispose();}
}
