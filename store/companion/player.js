"use strict";
const token = location.hash.slice(1);
history.replaceState(null, "", "/");
const button = document.getElementById("play");
const stopButton = document.getElementById("stop");
const headline = document.getElementById("headline");
const details = document.getElementById("details");
const label = document.getElementById("status");
const synth = window.speechSynthesis;
let approved = false, ended = false, queue = Promise.resolve();
function request(path, data, keepalive = false) {
  return fetch(path, {method: "POST", headers: {"X-Reader": token}, body: JSON.stringify(data),
    mode: "same-origin", credentials: "omit", redirect: "error", cache: "no-store", keepalive});
}
function finish() {
  if (ended) return;
  ended = true;
  speak({type: "cancel"});
  headline.textContent = "Reading session closed";
  details.textContent = "You can close this tab. Start again from your original page.";
  label.textContent = "";
  button.hidden = stopButton.hidden = true;
  document.querySelector("footer").hidden = true;
}
function send(event) {
  if (!approved || ended) return;
  if (event.kind === "start") label.textContent = "Playing";
  if (event.kind === "end") label.textContent = "Ready";
  if (event.kind === "error" || event.kind === "retrying") label.textContent = event.message;
  queue = queue.then(async () => {
    if (ended) return;
    const response = await request("/event", event);
    if (!response.ok) finish();
  }).catch(finish);
}
const speak = createReader(synth, SpeechSynthesisUtterance, send);
function catalog() {
  return synth.getVoices().filter(v => !v.localService && /^Microsoft .+ Online \(Natural\)/.test(v.name))
    .map(v => ({id:v.voiceURI, name:v.name, lang:v.lang, local:false}));
}
function refresh() {
  if (ended) return;
  const voices = catalog();
  if (approved) {send({kind:"voices", voices}); return;}
  button.disabled = !token || !voices.length;
  if (voices.length) label.textContent = "Online voices available. Choose a voice and speed in the original tab.";
}
synth.onvoiceschanged = refresh;
refresh();
setTimeout(() => {
  if (!ended && !approved && button.disabled) label.textContent = "No online voices found. Check your connection and Edge settings.";
}, 15000);
button.addEventListener("click", event => {
  if (!event.isTrusted || approved || ended || !catalog().length) return;
  approved = true;
  headline.textContent = "Connected to your reader";
  details.textContent = "Return to your page for word highlighting, pause, speed and voice controls.";
  label.textContent = "Waiting for text…";
  button.hidden = true;
  stopButton.textContent = "Stop sharing";
  refresh();
});
function stop() {
  if (ended) return;
  finish();
  request("/stop", {}, true).catch(() => {});
}
stopButton.onclick = stop;
window.addEventListener("pagehide", stop);
(async () => {
  while (!ended) {
    const response = await request("/next", {});
    if (!response.ok) break;
    const command = await response.json();
    if (!approved || ended || !command.type) continue;
    if (command.type === "pause") label.textContent = "Paused";
    if (command.type === "resume") label.textContent = "Playing";
    speak(command);
  }
})().catch(finish).then(finish);
