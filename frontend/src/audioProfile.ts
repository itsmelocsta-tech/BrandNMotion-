export type AudioProfile={name:string;duration:number;dynamicRange:number;sections:{label:string;energy:number}[]};
/** Signal measurements only. No transcription, lyrics, mood classification or music generation. */
export function measureAudio(channels:Float32Array[],sampleRate:number,name:string):AudioProfile {
  if(!channels.length||!channels[0].length||!Number.isFinite(sampleRate)||sampleRate<=0)throw Error("Audio has no decodable samples.");
  const length=channels[0].length,duration=length/sampleRate;
  if(duration>600)throw Error("Choose an audio sample under 10 minutes.");
  const blocks=Math.min(120,Math.max(1,Math.ceil(duration*2))),values:number[]=[];
  for(let b=0;b<blocks;b++){
    const start=Math.floor(b*length/blocks),end=Math.floor((b+1)*length/blocks),stride=Math.max(1,Math.floor((end-start)/2000));
    let sum=0,n=0;
    for(const channel of channels){for(let i=start;i<end;i+=stride){const v=channel[i]||0;sum+=v*v;n++;}}
    values.push(Math.sqrt(sum/Math.max(1,n)));
  }
  const peak=Math.max(...values,1e-9),low=Math.min(...values),db=peak<1e-6?0:20*Math.log10(peak/Math.max(low,1e-6));
  const count=Math.min(4,blocks),sections=Array.from({length:count},(_,i)=>{
    const a=Math.floor(i*blocks/count),b=Math.floor((i+1)*blocks/count);
    const average=values.slice(a,b).reduce((sum,v)=>sum+v,0)/Math.max(1,b-a);
    const energy=peak<1e-6?0:Math.round(100*average/peak);
    return {label:Math.round(i*duration/count)+'–'+Math.round((i+1)*duration/count)+'s',energy};
  });
  return {name:name.slice(0,180),duration:Math.round(duration*100)/100,dynamicRange:Math.round(Math.min(db,120)),sections};
}
export async function analyzeAudio(file:File):Promise<AudioProfile>{
  if(!file.type.startsWith('audio/')&&!/\.(mp3|wav|m4a|aac|ogg|flac|webm)$/i.test(file.name))throw Error("Choose a supported audio file.");
  if(file.size>40*1024*1024)throw Error("Choose an audio file smaller than 40 MB.");
  const ctx=new AudioContext();
  try{
    const audio=await ctx.decodeAudioData(await file.arrayBuffer());
    return measureAudio(Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i)),audio.sampleRate,file.name);
  }finally{await ctx.close().catch(()=>{});}
}
export function validAudioProfile(x:unknown):x is AudioProfile{
  if(!x||typeof x!=='object')return false;
  const p=x as AudioProfile;
  return typeof p.name==='string'&&p.name.length<=180&&Number.isFinite(p.duration)&&p.duration>0&&p.duration<=600&&Number.isFinite(p.dynamicRange)&&p.dynamicRange>=0&&p.dynamicRange<=120&&Array.isArray(p.sections)&&p.sections.length>0&&p.sections.length<=4&&p.sections.every(s=>typeof s.label==='string'&&Number.isFinite(s.energy)&&s.energy>=0&&s.energy<=100);
}
