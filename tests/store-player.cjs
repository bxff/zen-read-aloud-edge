const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const player = fs.readFileSync(path.join(__dirname,"../store/companion/player.js"),"utf8");
const tick = () => new Promise(resolve=>setImmediate(resolve));
function setup() {
  const events=[], speech=[], replies=[];
  const ui={};
  const control=id=>ui[id] ||= {addEventListener(name,fn){this[name]=fn;}};
  const aria = {name:"Microsoft Aria Online (Natural) - English (United States)",voiceURI:"aria",lang:"en-US",localService:false};
  const context={
    window:{speechSynthesis:{getVoices:()=>[aria,{...aria,localService:true}]},addEventListener(){}},
    document:{getElementById:control,querySelector:control},
    location:{hash:"#test"},history:{replaceState(){}},setTimeout(){},
    SpeechSynthesisUtterance:class {},
    createReader:()=>msg=>speech.push(msg.type),
    fetch(url,options){
      const body=JSON.parse(options.body);
      if(url==="/next")return new Promise(resolve=>replies.push(cmd=>resolve({ok:true,json:async()=>cmd})));
      events.push({url,body});
      return Promise.resolve({ok:true});
    }
  };
  vm.runInNewContext(player,context);
  return {ui,events,speech,replies};
}
(async()=>{
  const cancelled=setup();
  cancelled.ui.stop.onclick();
  assert.deepEqual(cancelled.events.map(e=>e.url),["/stop"]);
  const {ui,events,speech,replies}=setup();
  ui.play.click({isTrusted:false});
  replies.shift()({type:"speak"});
  await tick();
  assert.deepEqual(speech,[]);
  assert.deepEqual(events,[]);
  ui.play.click({isTrusted:true});
  await tick();
  assert.equal(events[0].body.voices.length,1);
  assert.equal(events[0].body.voices[0].id,"aria");
  replies.shift()({type:"speak"});
  await tick();
  assert.deepEqual(speech,["speak"]);
  ui.stop.onclick();
  replies.shift()({type:"speak"});
  await tick();
  assert.deepEqual(speech,["speak","cancel"]);
  assert.equal(events.at(-1).url,"/stop");
  console.log("Edge player requires a trusted click, supports cancel and ignores queued speech after Stop.");
})().catch(e=>{console.error(e);process.exitCode=1;});
