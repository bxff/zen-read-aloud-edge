// Only an explicit action in the current tab can load the reader.
const pending = new Map();
const title = "Read Aloud Companion";
browser.tabs.onRemoved.addListener(id => pending.delete(id));
browser.tabs.onUpdated.addListener((id, change) => {
  if (change.status === "loading" || "url" in change) pending.delete(id);
});
async function activate(tab, type = "toggle") {
  if (!tab || pending.has(tab.id)) return;
  const id = tab.id;
  const ticket = {};
  pending.set(id, ticket);
  const current = () => pending.get(id) === ticket;
  const send = () => browser.tabs.sendMessage(id, {type}, {frameId: 0});
  try {
    try {
      await send();
    } catch (error) {
      if (!/Receiving end does not exist|Could not establish connection/i.test(error.message)) throw error;
      if (!current()) return;
      await browser.tabs.insertCSS(id, {file: "highlight.css", frameId: 0});
      for (const file of ["text.js", "toolbar.js", "reader.js"]) {
        if (!current()) return;
        await browser.tabs.executeScript(id, {file, frameId: 0});
      }
      if (current()) await send();
    }
    if (current()) await browser.browserAction.setBadgeText({tabId: id, text: ""});
    if (current()) await browser.browserAction.setTitle({tabId: id, title});
  } catch {
    if (current()) await browser.browserAction.setBadgeText({tabId: id, text: "!"}).catch(() => {});
    if (current()) await browser.browserAction.setTitle({tabId: id, title: "Open an HTML page to read aloud."}).catch(() => {});
  } finally {
    if (current()) pending.delete(id);
  }
}
browser.commands.onCommand.addListener(async (_, tab) => {
  if (!tab) [tab] = await browser.tabs.query({active: true, currentWindow: true});
  await activate(tab);
});
browser.browserAction.onClicked.addListener(tab => activate(tab));
browser.menus.create({id: "read-selection", title: "Read aloud selection", contexts: ["selection"]});
browser.menus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "read-selection" && !info.frameId) return activate(tab, "read-selection");
});

let active;
browser.runtime.onConnect.addListener(client => {
  if (client.name !== "read-aloud" || client.sender.id !== browser.runtime.id ||
      !client.sender.tab || client.sender.frameId !== 0) return;
  active?.disconnect();
  const host = browser.runtime.connectNative("com.bxff.readaloud");
  let approved = false, closed = false;
  const voices = new Set();
  function fail(message) {
    if (closed) return;
    closed = true;
    host.disconnect();
    client.postMessage({kind: "failure", message});
  }
  client.onDisconnect.addListener(() => {
    closed = true;
    if (active === session) active = null;
    host.disconnect();
  });
  // Firefox doesn't fire onDisconnect at the end that called disconnect().
  const session = {disconnect() {
    closed = true;
    host.disconnect();
    client.disconnect();
  }};
  active = session;
  host.onDisconnect.addListener(() => fail("Check the desktop helper and Microsoft Edge. Close the reader and try again."));
  client.postMessage({kind: "voices", voices: []});
  host.onMessage.addListener(event => {
    if (closed) return;
    if (event.kind === "failure") return fail(event.message);
    if (event.kind === "voices") {
      // The player publishes a catalog only after a trusted click in Edge.
      const list = event.voices.filter(v => !v.local && /^Microsoft .+ Online \(Natural\)/.test(v.name))
        .map(v => ({id: v.id, name: v.name, lang: v.lang, provider: "Edge", batchText: true}));
      if (!list.length) return;
      voices.clear();
      for (const v of list) voices.add(v.id);
      approved = true;
      client.postMessage({kind: "voices", voices: list});
    } else if (approved && ["start","boundary","retrying","error","end"].includes(event.kind)) {
      client.postMessage(event);
    }
  });
  client.onMessage.addListener(cmd => {
    if (closed || !approved) return;
    if (["pause","resume","cancel"].includes(cmd.type)) host.postMessage({type: cmd.type});
    if (cmd.type === "speak" && voices.has(cmd.voice) && typeof cmd.text === "string" &&
        cmd.text.length <= 900 && Number.isFinite(cmd.rate) && cmd.rate >= 0.5 && cmd.rate <= 2) {
      host.postMessage({type: "speak", id: cmd.id, text: cmd.text, rate: cmd.rate, voice: cmd.voice});
    }
  });
});
