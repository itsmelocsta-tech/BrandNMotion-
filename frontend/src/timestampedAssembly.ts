import type {Clip} from "./assembleVideo";
import {canvasSize} from "./mediaFormat";
import {verifyVideoFile,verifyPlayableVideo,verifyAudioTrack,ASSEMBLY_TOLERANCE} from "./videoTiming";

/** Assemble video using decoded, timestamped frames, not the wall clock or HTML video playback. */
export async function timestampedAssembly(clips:Clip[],durations:number[],starts:number[],overlap:number,total:number,aspectRatio:string,audio:File|null|undefined,volume:number,context:AudioContext,onProgress?:(n:number)=>void):Promise<Blob|null>{
  if(typeof VideoEncoder==="undefined"||typeof VideoDecoder==="undefined"||total>120||total<=0)return null;
  const {Input,BlobSource,MP4,WEBM,CanvasSink,AudioBufferSink,CanvasSource,AudioBufferSource,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,Quality,getFirstEncodableVideoCodec,getFirstEncodableAudioCodec}=await import("mediabunny");
  const inputs=clips.map(clip=>new Input({formats:[MP4,WEBM],source:new BlobSource(clip.file)}));
  const iterators:AsyncGenerator<import("mediabunny").WrappedCanvas|null,void,unknown>[]=[];
  try{
    const tracks=await Promise.all(inputs.map(input=>input.getPrimaryVideoTrack()));
    if(tracks.some(track=>!track))return null;
    const videos=tracks.map(track=>track!);
    const offsets=await Promise.all(videos.map(track=>track.getFirstTimestamp()));
    const audioTracks=await Promise.all(inputs.map(input=>input.getPrimaryAudioTrack()));
    const hasAudio=Boolean(audio||audioTracks.some(Boolean));
    const canvas=document.createElement("canvas");[canvas.width,canvas.height]=canvasSize(aspectRatio);
    const ctx=canvas.getContext("2d");if(!ctx)return null;
    const fps=30,frames=Math.ceil(total*fps),step=total/frames;
    const quality=new Quality({bitrate:4_000_000}),audioQuality=new Quality({bitrate:128_000}),rate=48000;
    const avc=await getFirstEncodableVideoCodec(["avc"],{width:canvas.width,height:canvas.height,frameRate:fps,quality});
    const aac=hasAudio?await getFirstEncodableAudioCodec(["aac"],{numberOfChannels:2,sampleRate:rate,quality:audioQuality}):null;
    const mp4=Boolean(avc&&(!hasAudio||aac));
    const vcodec=mp4?avc:await getFirstEncodableVideoCodec(["vp9","vp8"],{width:canvas.width,height:canvas.height,frameRate:fps,quality});
    const acodec=mp4?aac:hasAudio?await getFirstEncodableAudioCodec(["opus"],{numberOfChannels:2,sampleRate:rate,quality:audioQuality}):null;
    if(!vcodec||(hasAudio&&!acodec))return null;
    // Decode original clip audio locally and mix against the exact same timeline as the video.
    let mixed:AudioBuffer|undefined;
    if(hasAudio){
      mixed=context.createBuffer(2,Math.ceil(total*rate),rate);
      const left=mixed.getChannelData(0),right=mixed.getChannelData(1);
      const mix=(buffer:AudioBuffer,at:number,clipIndex:number|null,gain:number)=>{
        const a=buffer.getChannelData(0),b=buffer.getChannelData(Math.min(1,buffer.numberOfChannels-1));
        const clipStart=clipIndex===null?0:starts[clipIndex],clipEnd=clipIndex===null?total:clipStart+durations[clipIndex];
        const first=Math.max(0,Math.ceil(at*rate),Math.ceil(clipStart*rate)),last=Math.min(left.length,Math.ceil((at+buffer.duration)*rate),Math.ceil(clipEnd*rate));
        for(let i=first;i<last;i++){
          const t=i/rate,p=Math.max(0,Math.min(a.length-1,(t-at)*buffer.sampleRate)),j=Math.floor(p),k=Math.min(j+1,a.length-1),f=p-j;
          let g=gain;
          if(clipIndex!==null&&overlap>0){
            if(clipIndex>0)g*=Math.min(1,Math.max(0,(t-clipStart)/overlap));
            if(clipIndex<clips.length-1)g*=Math.min(1,Math.max(0,(clipEnd-t)/overlap));
          }
          left[i]+=(a[j]*(1-f)+a[k]*f)*g;right[i]+=(b[j]*(1-f)+b[k]*f)*g;
        }
      };
      for(let i=0;i<audioTracks.length;i++){
        const track=audioTracks[i];if(!track)continue;
        for await(const chunk of new AudioBufferSink(track).buffers(undefined,offsets[i]+durations[i]))mix(chunk.buffer,starts[i]+chunk.timestamp-offsets[i],i,1);
      }
      if(audio){if(!audio.type.startsWith("audio/")||audio.size>40*1024*1024)throw Error("Choose an audio file smaller than 40 MB.");
        mix(await context.decodeAudioData(await audio.arrayBuffer()),0,null,Math.max(0,Math.min(2,volume)));
      }
      for(let i=0;i<left.length;i++){left[i]=Math.max(-1,Math.min(1,left[i]));right[i]=Math.max(-1,Math.min(1,right[i]));}
    }
    const format=mp4?new Mp4OutputFormat({fastStart:"in-memory"}):new WebMOutputFormat();
    const target=new BufferTarget(),output=new Output({format,target});
    const source=new CanvasSource(canvas,{codec:vcodec,quality,keyFrameInterval:2,...(vcodec==="avc"?{fullCodecString:"avc1.42001f"}:{})});
    output.addVideoTrack(source,{frameRate:fps});
    const audioSource=acodec&&mixed?new AudioBufferSource({codec:acodec,quality:audioQuality}):null;
    if(audioSource)output.addAudioTrack(audioSource);
    const times=Array.from({length:frames},(_,i)=>i*step);
    const videoEnds=await Promise.all(videos.map(track=>track.computeDuration()));
    try{
      await output.start();
      const draw=async(index:number,t:number,alpha:number)=>{
        if(!iterators[index]){
          const timestamps=times.filter(time=>time>=starts[index]&&time<starts[index]+durations[index]).map(time=>Math.max(offsets[index],Math.min(videoEnds[index]-0.001,offsets[index]+time-starts[index])));
          iterators[index]=new CanvasSink(videos[index],{width:canvas.width,height:canvas.height,fit:"cover",poolSize:2}).canvasesAtTimestamps(timestamps);
        }
        const {value,done}=await iterators[index].next();
        if(done||!value)throw Error("Could not decode source frame at "+t.toFixed(2)+"s.");
        ctx.globalAlpha=alpha;ctx.drawImage(value.canvas,0,0,canvas.width,canvas.height);ctx.globalAlpha=1;
      };
      await Promise.all([
        (async()=>{
          for(let i=0;i<frames;i++){
            const t=times[i],index=Math.max(0,starts.findLastIndex(start=>start<=t));
            const inBlend=index>0&&overlap>0&&t<starts[index]+overlap;
            ctx.fillStyle="#000";ctx.fillRect(0,0,canvas.width,canvas.height);
            if(inBlend)await draw(index-1,t,1);
            await draw(index,t,inBlend?Math.max(0,Math.min(1,(t-starts[index])/overlap)):1);
            await source.add(t,step,{keyFrame:i%(fps*2)===0});
            if(i%6===0){onProgress?.(Math.min(98,Math.round((i+1)/frames*100)));await new Promise<void>(resolve=>window.setTimeout(resolve,0));}
          }source.close();
        })(),
        (async()=>{if(audioSource&&mixed){await audioSource.add(mixed);audioSource.close();}})()
      ]);
      await output.finalize();
      if(!target.buffer)throw Error("No video data was encoded.");
      const result=new Blob([target.buffer],{type:format.mimeType});
      await verifyVideoFile(result,total,.1);await verifyPlayableVideo(result,total,ASSEMBLY_TOLERANCE);
      if(hasAudio)await verifyAudioTrack(result,total,ASSEMBLY_TOLERANCE);
      onProgress?.(100);return result;
    }catch(error){if(output.state!=="finalized"&&output.state!=="canceled")await output.cancel().catch(()=>{});throw error;}
  }finally{await Promise.all(iterators.map(iterator=>iterator.return().catch(()=>{})));inputs.forEach(input=>input.dispose());}
}
