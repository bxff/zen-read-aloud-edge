"use strict";
importScripts("speech.js");

const HOST = "com.bxff.readaloud.direct";
let port, session, reader, active, reconnect;
let voices = [];
function send(event) {
  if (port && session) port.postMessage({...event, session});
}

// Adapt the documented Edge TTS events to the shared word and retry engine.
// chrome.tts.stop() is browser-wide. Never stop unrelated speech while idle.
const synth = {
  getVoices: () => voices,
  cancel() {
    if (!active) return;
    active = null;
    chrome.tts.stop();
  },
  pause() { if (active) chrome.tts.pause(); },
  resume() { if (active) chrome.tts.resume(); },
  speak(u) {
    active = u;
    const failed = error => {
      if (active !== u) return;
      active = null;
      u.onerror({error});
    };
    chrome.tts.speak(u.text, {
      voiceName: u.voice.name, extensionId: u.voice.extensionId, lang: u.lang, rate: u.rate,
      onEvent(event) {
        if (active !== u) return;
        switch (event.type) {
          case "start": u.onstart(); break;
          case "word":
            u.onboundary({name:"word", charIndex:event.charIndex, charLength:event.length});
            break;
          case "end": active = null; u.onend(); break;
          case "interrupted": case "cancelled": failed("Playback stopped."); break;
          case "error": failed("synthesis-failed"); break;
        }
      }
    }, () => {
      if (chrome.runtime.lastError) failed("synthesis-unavailable");
    });
  }
};

async function discover(current) {
  for (let i = 0; i < 30 && reader === current; ++i) {
    const list = await chrome.tts.getVoices().catch(() => []);
    if (reader !== current) return;
    voices = list.filter(v => v.remote && /^Microsoft .+ Online \(Natural\)/.test(v.voiceName))
      .map(v => ({name:v.voiceName, voiceURI:v.voiceName, lang:v.lang, extensionId:v.extensionId, localService:false}));
    if (voices.length) {
      send({kind:"voices", voices:voices.map(v=>({id:v.voiceURI,name:v.name,lang:v.lang,local:false}))});
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (reader === current) send({kind:"failure",message:"No online Edge voices available. Check your connection."});
}

function closeReader() {
  reader?.({type:"cancel"});
  reader = session = null;
  voices = [];
  chrome.action.setBadgeText({text:""});
}
function receive(command) {
  if (command.type === "open") {
    closeReader();
    session = command.session;
    reader = createReader(synth, class {constructor(text){this.text = text;}}, send);
    chrome.action.setBadgeText({text:"ON"});
    discover(reader);
  } else if (reader && command.session === session) {
    if (command.type === "close") closeReader();
    else reader(command);
  }
}
function connect() {
  if (port) return;
  clearTimeout(reconnect);
  port = chrome.runtime.connectNative(HOST);
  port.onMessage.addListener(receive);
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    closeReader();
    port = null;
    reconnect = setTimeout(connect, 10000);
  });
}
chrome.action.onClicked.addListener(() => {
  if (!session) return connect();
  send({kind:"failure",message:"Stopped in Edge. Close the reader to end this session."});
  closeReader();
});
chrome.runtime.onInstalled.addListener(connect);
chrome.runtime.onStartup.addListener(connect);
connect();
