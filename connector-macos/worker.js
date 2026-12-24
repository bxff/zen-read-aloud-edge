/* Runs only in the private Edge process. No text or audio is persisted. */
function createReader(synth, Utterance, send, time = {set:(fn,ms)=>globalThis.setTimeout(fn,ms), clear:id=>globalThis.clearTimeout(id)}) {
  let current = null;
  const transient = new Set(["network", "synthesis-failed", "synthesis-unavailable", "audio-busy", "interrupted", "canceled"]);
  function clear(s) { time.clear(s.timer); s.timer = null; }
  function stop() {
    const s=current; current=null;
    if (s) { clear(s); s.attempt=null; }
    synth.cancel();
  }
  function emit(s,kind,extra={}) { if(current===s) send({kind,id:s.cmd.id,...extra}); }
  function arm(s,ms) {
    clear(s);
    if (!s.paused) s.timer=time.set(()=>retry(s,"The online voice stopped responding."),ms);
  }
  function retry(s,why) {
    if(current!==s) return;
    clear(s); s.attempt=null; synth.cancel();
    // A boundary identifies a word START, never proof the word finished.
    // Resume at that word rather than dropping it; at most it plays twice.
    if (s.position>s.previousRetry) s.tries=0;
    s.previousRetry=s.position;
    if (++s.tries>3 || ++s.total>10) {
      emit(s,"error",{message:why+" The online voice could not reconnect."}); current=null; return;
    }
    s.waiting=true;
    emit(s,"retrying",{message:"Reconnecting voice at the last word…"});
    if(!s.paused) s.timer=time.set(()=>launch(s),[350,1000,2500][s.tries-1]);
  }
  function launch(s) {
    if(current!==s || s.paused) return;
    clear(s); s.waiting=false; s.began=false; s.words=false;
    const from=s.position, u=new Utterance(s.cmd.text.slice(from));
    const ours=()=>current===s && s.attempt===u;
    u.voice=s.voice; u.lang=s.voice.lang; u.rate=s.cmd.rate; s.attempt=u;
    function watch() {
      if(s.voice.localService) return;
      // Some voices emit no word boundaries. Allow the whole utterance in
      // that case; use the short watchdog only after word events are known.
      arm(s,!s.began ? 12000 : s.words ? Math.max(11000, Math.min(90000, (s.lastLength||0)*220 / Math.max(.5,u.rate))) :
        Math.max(15000,Math.min(300000,10000 + u.text.length*230/Math.max(.5,u.rate))));
    }
    s.watch=watch;
    u.onstart=()=>{ if(!ours())return;s.began=true;emit(s,"start");watch(); };
    u.onboundary=e=>{
      if(!ours() || s.paused) return;
      if(!Number.isInteger(e.charIndex) || e.charIndex<0 || e.charIndex>=u.text.length) return;
      const absolute=from+e.charIndex;
      if(e.name==="word"){if(absolute<s.position)return;s.position=absolute;s.words=true;s.lastLength=e.charLength;}
      emit(s,"boundary",{offset:absolute,length:e.charLength,boundary:e.name});watch();
    };
    u.onend=e=>{
      if(!ours())return;
      // Not all engines use end.charIndex consistently, so do not infer
      // truncation from its value alone. Explicit errors/silence are retryable.
      clear(s);s.attempt=null;emit(s,"end");current=null;
    };
    u.onerror=e=>{
      if(!ours())return;
      if(!s.voice.localService && transient.has(e.error)) return retry(s,e.error);
      clear(s);s.attempt=null;emit(s,"error",{message:e.error || "Speech failed."});current=null;
    };
    watch();synth.speak(u);
  }
  return cmd=>{
    if(cmd.type==="cancel") return stop();
    if(cmd.type==="pause" && current) {
      current.paused=true;clear(current);synth.pause();return;
    }
    if(cmd.type==="resume" && current){
      const s=current;s.paused=false;synth.resume();
      if(s.waiting) launch(s);else if(s.attempt) s.watch();return;
    }
    if(cmd.type!=="speak")return;
    stop();
    const voice=synth.getVoices().find(v=>v.voiceURI===cmd.voice);
    if(!voice){send({kind:"error",id:cmd.id,message:"That Edge voice is unavailable."});return;}
    if(synth.paused)synth.resume();
    current={cmd,voice,position:0,tries:0,total:0,previousRetry:0,attempt:null,waiting:false,paused:false};
    launch(current);
  };
}
if(typeof module!=="undefined" && module.exports) module.exports={createReader};
else (async()=>{
  const headers={"X-Reader":location.hash.slice(1)};
  history.replaceState(null,"","/");
  const synth=window.speechSynthesis;
  let output=Promise.resolve();
  const send=event=>{ output=output.then(()=>fetch("/event",{method:"POST",headers,body:JSON.stringify(event)})).catch(()=>{}); };
  const speak=createReader(synth,SpeechSynthesisUtterance,send);
  function voices(){send({kind:"voices",voices:synth.getVoices().map(v=>({name:v.name,lang:v.lang,id:v.voiceURI,local:v.localService}))});}
  synth.onvoiceschanged=voices;voices();
  while(true){
    let cmd;
    try{cmd=await(await fetch("/next",{method:"POST",headers})).json();}
    catch{await new Promise(r=>setTimeout(r,500));continue;}
    speak(cmd);
  }
})();
