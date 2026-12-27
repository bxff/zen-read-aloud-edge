const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = path.join(__dirname, "../store/addon");
const manifest = JSON.parse(fs.readFileSync(path.join(root,"manifest.json")));
const id = manifest.browser_specific_settings.gecko.id;
assert.deepEqual(manifest.permissions.sort(), ["activeTab","menus","nativeMessaging","storage"]);
assert.deepEqual(manifest.browser_specific_settings.gecko.data_collection_permissions.required, ["websiteContent"]);
assert.equal(manifest.content_scripts, undefined);
function event() {
  return {addListener(listener) {this.emit = listener;}};
}
function port() {
  return {
    name:"read-aloud", sender:{id, tab:{id:1},frameId:0}, sent:[],
    onMessage:event(), onDisconnect:event(),
    postMessage(data) { this.sent.push(data); },
    disconnect() { this.closed = true; }
  };
}
const hosts = [], calls = [];
let receiver = false;
const browser = {
  runtime:{id, onConnect:event(), connectNative(name) {
    assert.equal(name, "com.bxff.readaloud.direct");
    const host=port(); hosts.push(host); return host;
  }},
  browserAction:{onClicked:event(),async setTitle(){},async setBadgeText(){}},
  commands:{onCommand:event()}, menus:{create(){},onClicked:event()},
  tabs:{onUpdated:event(),onRemoved:event(),
    async sendMessage(tab,msg) {
      assert.equal(tab,1);
      if (!receiver) throw Error("Receiving end does not exist");
      calls.push(msg.type);
    },
    async insertCSS(tab,{file}) {calls.push(file);},
    async executeScript(tab,{file}) {
      calls.push(file);
      if(file==="reader.js") receiver=true;
    }}
};
vm.runInNewContext(fs.readFileSync(path.join(root,"background.js"),"utf8"),{browser});
async function run() {
  const tab = {id:1};
  await browser.commands.onCommand.emit("toggle",tab);
  await browser.browserAction.onClicked.emit(tab);
  await browser.menus.onClicked.emit({menuItemId:"read-selection",frameId:0},tab);
  assert.deepEqual(calls,["highlight.css","text.js","toolbar.js","reader.js","toggle","toggle","read-selection"]);
  receiver=false;
  calls.length=0;
  browser.tabs.insertCSS=async () => browser.tabs.onUpdated.emit(1,{status:"loading"});
  await browser.commands.onCommand.emit("toggle",tab);
  assert.deepEqual(calls,[]);
  const forged=port();
  forged.sender.id="other";
  browser.runtime.onConnect.emit(forged);
  assert.equal(hosts.length,0);
  const client=port();
  browser.runtime.onConnect.emit(client);
  const host=hosts[0];
  const speak={type:"speak",voice:"aria",text:"synthetic",id:4,rate:1};
  client.onMessage.emit(speak);
  assert.equal(host.sent.length,0);
  host.onMessage.emit({kind:"voices",voices:[
    {name:"Local",id:"system",local:true},
    {name:"Microsoft Aria Online (Natural) - English (United States)",lang:"en-US",id:"aria",local:false}
  ]});
  assert.equal(client.sent.at(-1).voices.length,1);
  client.onMessage.emit({...speak,voice:"system"});
  client.onMessage.emit({...speak,text:"x".repeat(901)});
  client.onMessage.emit({...speak,url:"file:///never-send-this"});
  assert.deepEqual(JSON.parse(JSON.stringify(host.sent)),[speak]);
  const second=port();
  browser.runtime.onConnect.emit(second);
  assert.ok(client.closed && host.closed);
  second.onMessage.emit(speak);
  assert.equal(hosts[1].sent.length,0);
  second.onDisconnect.emit();
  assert.ok(hosts[1].closed);
  console.log("Store activation, navigation cancellation, voice readiness, voice filtering and disconnect passed.");
}
run().catch(e=>{console.error(e);process.exitCode=1;});
