const extension = browser;
let activeClient = null;
const pdfControls = new Map();
const pdfPageURL = extension.runtime.getURL("pdfjs/web/viewer.html");
const frameByTab = new Map();
// Navigation drops this document's pending work, even on a same-URL reload.
const injectionsByTab = new Map();
const {js: contentScripts, css: contentStyles} = extension.runtime.getManifest().content_scripts[0];

extension.runtime.onMessage.addListener((message, sender) => {
  if (message.type === "speech-settings" && sender.id === extension.runtime.id) return extension.runtime.openOptionsPage();
  if (sender.tab && message.type === "frame") frameByTab.set(sender.tab.id, sender.frameId);
});
function invalidateTab(tabId) {
  frameByTab.delete(tabId);
  injectionsByTab.delete(tabId);
}
extension.tabs.onRemoved.addListener(invalidateTab);
extension.tabs.onUpdated.addListener((id, change) => {
  if (change.status === "loading" || "url" in change) invalidateTab(id);
});

extension.runtime.onConnect.addListener(client => {
  if (client.name === "reader-toolbar" && client.sender.id === extension.runtime.id && client.sender.tab && client.sender.frameId > 0) {
    const host = extension.tabs.connect(client.sender.tab.id,{frameId:0,name:"reader-toolbar-host"});
    client.onMessage.addListener(message=>host.postMessage(message));
    host.onMessage.addListener(message=>client.postMessage(message));
    client.onDisconnect.addListener(()=>host.disconnect());
    host.onDisconnect.addListener(()=>client.disconnect());
    return;
  }
  if (client.name === "pdf-controls" && client.sender.url?.split(/[?#]/)[0] === pdfPageURL) {
    const tabId = client.sender.tab?.id;
    pdfControls.set(tabId, client);
    client.onDisconnect.addListener(() => {
      if (pdfControls.get(tabId) === client) pdfControls.delete(tabId);
    });
    return;
  }
  if (client.name !== "read-aloud" || client.sender.id !== extension.runtime.id) return;
  activeClient?.close();
  const dispose = openVoiceSession(client);
  const session = {close() { dispose(); client.disconnect(); }};
  activeClient = session;
  client.onDisconnect.addListener(() => {
    dispose();
    if (activeClient === session) activeClient = null;
  });
});

extension.menus.create({ id: "read-here", title: "Read aloud from here", contexts: ["page", "link", "frame"] });
extension.menus.create({ id: "read-selection", title: "Read aloud selection", contexts: ["selection"] });
function noReceiver(error) {
  return /Receiving end does not exist|Could not establish connection/i.test(error?.message || "");
}
async function deliver(tabId, type, frameId, current) {
  // A menu action belongs to its original frame. Only toggles can fall back
  // to the top frame, which also hosts the toolbar for subframe readers.
  const missing = [];
  for (const frame of frameId ? [frameId, 0] : [0]) {
    if (!current()) return [];
    const probe = frame !== frameId && type !== "toggle";
    try {
      await extension.tabs.sendMessage(tabId, {type: probe ? "reader-ready" : type}, {frameId: frame});
      return probe ? missing : [];
    } catch (error) {
      if (noReceiver(error)) missing.push(frame);
      else if (!frame || type !== "toggle") return null; // Still allow PDF routing, never inject.
    }
  }
  return missing;
}
function canInject(url) {
  return /^(https?|file):/.test(url);
}
async function injectContent(tabId, frameId, current) {
  for (const file of contentStyles) {
    if (!current()) return;
    await extension.tabs.insertCSS(tabId, {frameId, file});
  }
  for (const file of contentScripts) {
    if (!current()) return;
    await extension.tabs.executeScript(tabId, {frameId, file});
  }
}
async function openPDF(tab, selection) {
  const args = new URLSearchParams({source: tab.url, play: "1"});
  if (selection) args.set("selection", selection);
  await extension.tabs.update(tab.id, {url: pdfPageURL + "?" + args + new URL(tab.url).hash});
  await extension.browserAction.setBadgeText({tabId: tab.id, text: ""});
}
async function isPDF(url) {
  if (!canInject(url)) return false;
  if (/\.pdf$/i.test(new URL(url).pathname)) return true;
  if (!/^https?:/.test(url)) return false;
  try {
    const response = await fetch(url, {method: "HEAD", credentials: "include"});
    return response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() === "application/pdf";
  } catch { return false; }
}
async function activate(tab, type, frameId, selection = "") {
  if (!tab) return;
  const viewer = pdfControls.get(tab.id);
  if (viewer) { viewer.postMessage({type}); return; }
  const injections = injectionsByTab.get(tab.id) || new Map();
  injectionsByTab.set(tab.id, injections);
  const current = () => injectionsByTab.get(tab.id) === injections;
  let title = "Read Aloud", badge = "";
  try {
    const missing = await deliver(tab.id, type, frameId || 0, current);
    if (!current()) return;
    if (!missing || missing.length) {
      if (!canInject(tab.url)) throw Error("Unsupported page");
      const pdf = await isPDF(tab.url);
      if (!current()) return;
      if (pdf) {
        await openPDF(tab, selection);
        return;
      }
      if (!missing) throw Error("Reader delivery failed");
      for (const frame of missing) {
        if (!current()) return;
        if (!injections.has(frame)) {
          const pending = injectContent(tab.id, frame, current).finally(() => injections.delete(frame));
          injections.set(frame, pending);
        }
        await injections.get(frame);
      }
      if (!current()) return;
      await extension.tabs.sendMessage(tab.id, {type}, {frameId: missing[0]});
    }
  } catch {
    badge = "!";
    title = "Open or reload a web page to read aloud.";
  }
  if (!current()) return;
  await extension.browserAction.setBadgeText({tabId: tab.id, text: badge});
  if (current()) await extension.browserAction.setTitle({tabId: tab.id, title});
}
extension.menus.onClicked.addListener((info, tab) => activate(tab, info.menuItemId, info.frameId, info.selectionText));
extension.commands.onCommand.addListener(async (command, tab) => {
  if (!tab) [tab] = await extension.tabs.query({active: true, currentWindow: true});
  if (tab) await activate(tab, "toggle", frameByTab.get(tab.id));
});
extension.browserAction.onClicked.addListener(tab => activate(tab, "toggle", frameByTab.get(tab.id)));
