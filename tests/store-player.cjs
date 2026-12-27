const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {createReader} = require("../connector-macos/worker.js");
const root = path.join(__dirname,"../store/companion/edge");
const manifest = JSON.parse(fs.readFileSync(path.join(root,"manifest.json")));
assert.deepEqual(manifest.permissions.sort(), ["nativeMessaging","tts"]);
assert.equal(manifest.host_permissions, undefined);
const player = fs.readFileSync(path.join(root,"player.js"),"utf8");
const tick = () => new Promise(resolve=>setImmediate(resolve));
function event() {return {addListener(fn){this.emit=fn;}};}
const spoken=[], messages=[], actions=[];
const port={onMessage:event(),onDisconnect:event(),postMessage(m){messages.push(m);}};
const aria = {voiceName:"Microsoft Aria Online (Natural) - English (United States)",lang:"en-US",remote:true,extensionId:"microsoft"};
const chrome={
  runtime:{onInstalled:event(),onStartup:event(),connectNative(name){
    assert.equal(name,"com.bxff.readaloud.direct");return port;
  }},
  action:{setBadgeText(){},onClicked:event()},
  tts:{
    async getVoices(){return [aria,{...aria,remote:false},{...aria,voiceName:"Other"}];},
    speak(text,opts,callback){spoken.push({text,opts});callback();},
    pause(){actions.push("pause");},resume(){actions.push("resume");},stop(){actions.push("stop");}
  }
};
vm.runInNewContext(player,{chrome,importScripts(f){assert.equal(f,"speech.js");},createReader,setTimeout,clearTimeout});
const cmd=(session,type,extra={})=>port.onMessage.emit({session,type,...extra});
const speak=session=>cmd(session,"speak",{text:"Orange leaves",voice:aria.voiceName,id:4,rate:1.25});
(async()=>{
  assert.equal(messages.length,0);
  assert.equal(spoken.length,0);
  cmd(1,"open");
  cmd(1,"close");
  await tick();
  assert.equal(messages.length,0);
  for (const session of [2,3]) {
    cmd(session,"open");
    await tick();
    const catalog=messages.at(-1);
    assert.equal(catalog.session,session);
    assert.equal(catalog.voices.length,1);
    assert.equal(catalog.voices[0].id,aria.voiceName);
    speak(session-1);
    assert.equal(spoken.length,session-2);
    speak(session);
    const {text,opts}=spoken.at(-1);
    assert.equal(text,"Orange leaves");
    assert.equal(opts.extensionId,aria.extensionId);
    assert.equal(opts.rate,1.25);
    opts.onEvent({type:"start"});
    opts.onEvent({type:"word",charIndex:7,length:6});
    assert.equal(messages.at(-1).offset,7);
    cmd(session,"pause");
    cmd(session,"resume");
    cmd(session,"close");
    const count=messages.length;
    opts.onEvent({type:"end"});
    assert.equal(messages.length,count);
  }
  assert.deepEqual(actions,["pause","resume","stop","pause","resume","stop"]);
  cmd(4,"open");await tick();speak(4);
  chrome.action.onClicked.emit();
  assert.equal(messages.at(-1).kind,"failure");
  assert.equal(actions.at(-1),"stop");
  console.log("Edge starts on the reading command, filters voices, forwards word timing, pauses and stops across sessions.");
})().catch(e=>{console.error(e);process.exitCode=1;});
