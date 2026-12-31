import { useEffect, useRef, useState } from 'react';

type Props = { text: string; onRecording?: (file: File) => void; disabled?: boolean };
/** Audio stays on this device. No speech recognition, network TTS or provider requests. */
export default function VoiceTools({text,onRecording,disabled=false}:Props) {
  const [recording,setRecording]=useState(false);
  const [requesting,setRequesting]=useState(false);
  const [message,setMessage]=useState('');
  const [speaking,setSpeaking]=useState(false);
  const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
  const stream=useRef<MediaStream|null>(null);
  const recorder=useRef<MediaRecorder|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const active=useRef(true);
  const utterance=useRef<SpeechSynthesisUtterance|null>(null);
  useEffect(()=>{
    active.current=true;
    const synth=window.speechSynthesis;
    const refresh=()=>setVoices(synth?.getVoices().filter(v=>v.localService===true)||[]);
    refresh();synth?.addEventListener('voiceschanged',refresh);
    return ()=>{
      active.current=false;synth?.removeEventListener('voiceschanged',refresh);
      if(timer.current)clearTimeout(timer.current);
      if(recorder.current?.state==='recording')recorder.current.stop();
      stream.current?.getTracks().forEach(t=>t.stop());
      if(utterance.current)synth?.cancel();
    };
  },[]);
  const stop=()=>{
    if(timer.current)clearTimeout(timer.current);
    if(recorder.current?.state==='recording')recorder.current.stop();
  };
  const start=async()=>{
    if(recording||requesting||!onRecording)return;
    setMessage('');setRequesting(true);
    try{
      if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error('Microphone recording is not supported here.');
      const audio=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!active.current){audio.getTracks().forEach(t=>t.stop());return;}
      stream.current=audio;
      const rec=new MediaRecorder(audio);recorder.current=rec;const chunks:Blob[]=[];
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      rec.onerror=()=>{if(active.current)setMessage('Recording failed. Try again.');stop();};
      rec.onstop=()=>{
        audio.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;
        if(timer.current)clearTimeout(timer.current);
        if(!active.current)return;
        setRecording(false);
        const type=rec.mimeType||chunks[0]?.type||'audio/webm';
        if(!chunks.length){setMessage('No microphone audio was recorded.');return;}
        const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm';
        onRecording(new File(chunks,'voice-recording.'+ext,{type}));
        setMessage('Recording saved to the audio analysis on this device.');
      };
      rec.start();setRecording(true);setMessage('Recording… 60-second maximum.');
      timer.current=setTimeout(stop,60000);
    }catch(e){
      stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
      if(active.current)setMessage(e instanceof Error&&e.name==='NotAllowedError'?'Microphone permission was denied. Allow it in your device settings and retry.':e instanceof Error?e.message:'Microphone unavailable.');
    }finally{if(active.current)setRequesting(false);}
  };
  const speak=()=>{
    if(!text.trim()||!window.speechSynthesis)return;
    const local=window.speechSynthesis.getVoices().filter(v=>v.localService===true&&v.lang.toLowerCase().startsWith('en'));
    const voice=local.find(v=>/enhanced|premium|natural/i.test(v.name))||local.find(v=>v.lang==='en-US')||local[0];
    if(!voice){setMessage('No local English voice is installed. Enable a device voice in accessibility settings.');return;}
    window.speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text.slice(0,3000));u.voice=voice;u.lang=voice.lang;u.rate=.95;utterance.current=u;
    u.onend=()=>{if(active.current){setSpeaking(false);utterance.current=null;}};
    u.onerror=()=>{if(active.current){setSpeaking(false);utterance.current=null;setMessage('Device voice playback stopped or is unavailable.');}};
    setSpeaking(true);setMessage('Playing '+voice.name+' (device voice).');window.speechSynthesis.speak(u);
  };
  return <div className="voice-tools" aria-label="Device voice tools">
    <div className="action-row">
      {onRecording&&<button type="button" className="secondary" disabled={requesting||(!recording&&disabled)} onClick={recording?stop:()=>void start()}>{recording?'Stop recording':requesting?'Requesting microphone…':'Record microphone'}</button>}
      <button type="button" className="secondary" disabled={!speaking&&(!text.trim()||disabled)} onClick={()=>{if(speaking){window.speechSynthesis?.cancel();setSpeaking(false);utterance.current=null;}else speak();}}>{speaking?'Stop voice':'Read aloud'}</button>
    </div>
    <p className="hint">Microphone records an audio file, not dictation. Read aloud uses only installed English device voices{voices.some(v=>v.lang.startsWith('en'))?'':' if available'}. No paid voice service.</p>
    {message&&<p role="status">{message}</p>}
  </div>;
}
