const {strict:a}=require('node:assert'),{createReader}=require('../connector-macos/worker.js');
function setup(local=false){
 let clock=0,i=0,tasks=new Map(),events=[],us=[],voice={voiceURI:"aria",lang:"en-US",localService:local},synth={paused:false,getVoices:()=>[voice],cancel(){},speak:u=>us.push(u),pause(){this.paused=true},resume(){this.paused=false}};
 function tick(n){const end=clock+n;while(true){let first=[...tasks.entries()].sort((a,b)=>a[1].at-b[1].at)[0];if(!first||first[1].at>end)break;clock=first[1].at;tasks.delete(first[0]);first[1].run();}clock=end}
 const send=createReader(synth,class {constructor(text){this.text=text}},e=>events.push(e),{set:(run,n)=>(tasks.set(++i,{at:clock+n,run}),i),clear:id=>tasks.delete(id)});
 send({type:"speak",id:1,text:"one two three four",rate:1,voice:"aria"});return {send,us,events,tick};
}
{let x=setup(),u=x.us[0];u.onstart();u.onboundary({name:"word",charIndex:4,charLength:3});u.onerror({error:"network"});u.onend({});x.tick(400);a.equal(x.us[1].text,"two three four");x.us[1].onstart();x.us[1].onboundary({name:"word",charIndex:4,charLength:5});a.equal(x.events.at(-1).offset,8);x.us[1].onend({});a.equal(x.events.filter(e=>e.kind==="end").length,1)}
{let x=setup();x.us[0].onstart();x.us[0].onboundary({name:"word",charIndex:0,charLength:3});x.tick(10999);a.equal(x.us.length,1);x.tick(352);a.equal(x.us.length,2);}
{let x=setup();x.us[0].onerror({error:"network"});x.send({type:"pause"});x.tick(60000);a.equal(x.us.length,1);x.send({type:"resume"});a.equal(x.us.length,2);x.send({type:"cancel"});x.us[1].onstart();x.us[1].onerror({error:"network"});x.tick(60000);a.equal(x.us.length,2)}
{let x=setup();for(let n=0;n<4;n++){x.us[n].onerror({error:"network"});x.tick(3000)}a.equal(x.us.length,4);a.equal(x.events.at(-1).kind,"error");}
{let x=setup();x.us[0].onerror({error:"not-allowed"});x.tick(60000);a.equal(x.us.length,1);a.equal(x.events.at(-1).kind,"error")}
{let x=setup(true);x.tick(60000);a.equal(x.us.length,1);x.us[0].onerror({error:"network"});a.equal(x.events.at(-1).kind,"error")}
{let x=setup();x.us[0].onerror({error:"network"});x.send({type:"speak",id:2,text:"replaced",voice:"aria",rate:1});x.us[0].onend({});x.tick(351);a.equal(x.us.length,2);a.equal(x.events.filter(e=>e.kind==="end").length,0)}
console.log('7 retry, timeout, stale event, pause, cancellation, replacement, native error scenarios passed');
// The same Edge worker is used by both installers.
const fs = require("node:fs"), path=require("node:path"), vm=require("node:vm");
a.deepEqual(fs.readFileSync(path.join(__dirname,"../connector-macos/worker.js")),fs.readFileSync(path.join(__dirname,"../connector-windows/worker.js")));
// Browser globals reject calling setTimeout/clearTimeout as object methods.
{
 const context={module:{exports:{}},exports:{}};
 vm.createContext(context);
 vm.runInContext(`let seq=0;globalThis.timers=new Map();globalThis.setTimeout=function(fn,ms){if(this!==globalThis)throw new TypeError("Illegal invocation");const id=++seq;timers.set(id,{fn,ms});return id;};globalThis.clearTimeout=function(id){if(this!==globalThis)throw new TypeError("Illegal invocation");timers.delete(id);};`,context);
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../connector-macos/worker.js"),"utf8"),context);
 const utterances=[],events=[];
 const synth={paused:false,getVoices:()=>[{voiceURI:"aria",lang:"en-US",localService:false}],cancel(){},speak:u=>utterances.push(u),pause(){this.paused=true},resume(){this.paused=false}};
 const send=context.module.exports.createReader(synth,class{constructor(text){this.text=text}},event=>events.push(event));
 send({type:"speak",id:1,text:"one two",rate:1,voice:"aria"});
 a.equal(utterances.length,1);
 a.equal(context.timers.size,1);
 utterances[0].onstart();
 utterances[0].onend({});
 a.equal(context.timers.size,0);
 console.log('Browser timer invocation works with the default timer implementation');
}
