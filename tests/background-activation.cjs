const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../extension/background.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "../extension/manifest.json"), "utf8"));
const EXTENSION_ID = "read-aloud-edge@local.codex";
const NO_RECEIVER = "Could not establish connection. Receiving end does not exist.";
const plain = value => JSON.parse(JSON.stringify(value));

function setup({ receivers = [], failInjection = false, pdfContentType = "text/html; charset=UTF-8", fetchImpl = null, onInjected = null } = {}) {
  const calls = { messages: [], injected: [], styles: [], badges: [], titles: [], updates: [], fetches: [], queries: 0 };
  const listeners = {};
  const listenersByEvent = name => ({ addListener(fn) { listeners[name] = fn; } });
  const pdfViewerURL = "moz-extension://test-uuid/pdfjs/web/viewer.html";
  const injected = new Set(receivers);

  const browser = {
    runtime: {
      id: EXTENSION_ID,
      getManifest: () => manifest,
      getURL: value => "moz-extension://test-uuid/" + value,
      openOptionsPage() {},
      onMessage: listenersByEvent("runtimeMessage"),
      onConnect: listenersByEvent("runtimeConnect"),
    },
    tabs: {
      onRemoved: listenersByEvent("tabRemoved"),
      onUpdated: listenersByEvent("tabUpdated"),
      connect() { throw new Error("Unexpected tabs.connect"); },
      query() { calls.queries++; return Promise.resolve([{ id: 999, url: "https://wrong.example/", active: true, windowId: 2 }]); },
      update(tabId, details) { calls.updates.push({ tabId, details }); return Promise.resolve(); },
      sendMessage(tabId, message, options = {}) {
        const frameId = options.frameId ?? 0;
        calls.messages.push({ tabId, message, frameId });
        if (!injected.has(tabId + ":" + frameId)) return Promise.reject(new Error(NO_RECEIVER));
        return Promise.resolve();
      },
      insertCSS(tabId, details) {
        calls.styles.push({ tabId, details });
        if (failInjection) return Promise.reject(new Error("Missing host permission for the tab"));
        return Promise.resolve();
      },
      executeScript(tabId, details) {
        calls.injected.push({ tabId, details });
        if (failInjection) return Promise.reject(new Error("Missing host permission for the tab"));
        if (onInjected) onInjected(tabId, details);
        if (details.file === "reader.js") injected.add(tabId + ":" + (details.frameId ?? 0));
        return Promise.resolve([null]);
      },
    },
    commands: { onCommand: listenersByEvent("command") },
    menus: {
      create() {},
      onClicked: listenersByEvent("menu"),
    },
    browserAction: {
      setBadgeText({ tabId, text }) { calls.badges.push({ tabId, text }); return Promise.resolve(); },
      setTitle({ tabId, title }) { calls.titles.push({ tabId, title }); return Promise.resolve(); },
      onClicked: listenersByEvent("action"),
    },
  };

  const context = {
    browser,
    URL,
    URLSearchParams,
    console,
    fetch: async (target, options) => {
      if (fetchImpl) return fetchImpl(target, options);
      calls.fetches.push({ target, options });
      return { headers: { get: name => name.toLowerCase() === "content-type" ? pdfContentType : null } };
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { calls, listeners, pdfViewerURL };
}

async function run() {
  // Command routing must use the tab supplied by Firefox's onCommand event.
  // That is the tab that received the user-gesture activeTab grant needed to
  // inject the reader on demand for https:// and file:// pages.
  {
    const { calls, listeners } = setup();
    const tab = { id: 7, url: "https://example.com/article", active: true, windowId: 1 };
    await listeners.command("toggle", tab);
    assert.equal(calls.queries, 0, "shell command uses the event tab instead of querying another window");
    assert.deepEqual(calls.messages.map(m => [m.tabId, m.message.type, m.frameId]), [
      [7, "toggle", 0],
      [7, "toggle", 0],
    ]);
    assert.deepEqual(calls.styles.map(c => [c.tabId, c.details.file, c.details.frameId]), [
      [7, "highlight.css", 0],
    ]);
    assert.deepEqual(calls.injected.map(c => [c.tabId, c.details.file, c.details.frameId]), [
      [7, "text.js", 0],
      [7, "toolbar.js", 0],
      [7, "frame-toolbar.js", 0],
      [7, "reader.js", 0],
    ]);
    assert.equal(calls.fetches.length, 1, "PDF content-type probe only runs when no receiver responds");
    assert.deepEqual(plain(calls.badges.at(-1)), { tabId: 7, text: "" });
    assert.deepEqual(plain(calls.titles.at(-1)), { tabId: 7, title: "Read Aloud" });

    const beforeInjections = calls.injected.length;
    const beforeFetches = calls.fetches.length;
    await listeners.command("toggle", tab);
    assert.equal(calls.injected.length, beforeInjections, "successful receiver is not injected twice");
    assert.equal(calls.fetches.length, beforeFetches, "working page skips HEAD probing");
    assert.deepEqual(plain(calls.messages.slice(-1)[0]), { tabId: 7, message: { type: "toggle" }, frameId: 0 });
  }

  // Fresh local file: Firefox does not preload content scripts without the
  // optional persistent file permission. ActiveTab injection handles it with
  // no file host permission and no network probe.
  {
    const { calls, listeners } = setup();
    const tab = { id: 9, url: "file:///tmp/readaloud-fixture.html", active: true, windowId: 1 };
    await listeners.command("toggle", tab);
    assert.equal(calls.fetches.length, 0, "file:// HTML is not sent to any network service");
    assert.deepEqual(calls.styles.map(c => [c.tabId, c.details.file]), [[9, "highlight.css"]]);
    assert.deepEqual(calls.injected.map(c => [c.tabId, c.details.file]), [
      [9, "text.js"],
      [9, "toolbar.js"],
      [9, "frame-toolbar.js"],
      [9, "reader.js"],
    ]);
    assert.deepEqual(calls.messages.map(m => [m.tabId, m.message.type, m.frameId]), [
      [9, "toggle", 0],
      [9, "toggle", 0],
    ]);
    assert.deepEqual(plain(calls.badges.at(-1)), { tabId: 9, text: "" });
  }

  // Subframe commands route to the last pointer frame; if both that frame and
  // the top frame lack content scripts, inject both and deliver to the frame.
  {
    const { calls, listeners } = setup();
    listeners.runtimeMessage({ type: "frame" }, { id: EXTENSION_ID, tab: { id: 8 }, frameId: 5 });
    const tab = { id: 8, url: "https://example.com/framed", active: true, windowId: 1 };
    await listeners.command("toggle", tab);
    assert.deepEqual(calls.messages.map(m => [m.frameId, m.message.type]), [
      [5, "toggle"],
      [0, "toggle"],
      [5, "toggle"],
    ]);
    assert.deepEqual(calls.styles.map(c => c.details.frameId), [5, 0]);
    assert.deepEqual(calls.injected.map(c => [c.details.frameId, c.details.file]), [
      [5, "text.js"], [5, "toolbar.js"], [5, "frame-toolbar.js"], [5, "reader.js"],
      [0, "text.js"], [0, "toolbar.js"], [0, "frame-toolbar.js"], [0, "reader.js"],
    ]);
    assert.deepEqual(plain(calls.badges.at(-1)), { tabId: 8, text: "" });
  }

  // Keep the existing fallback: a missing subframe receiver falls back to a
  // working top-frame reader without injecting over existing scripts.
  {
    const { calls, listeners } = setup({ receivers: ["11:0"] });
    listeners.runtimeMessage({ type: "frame" }, { id: EXTENSION_ID, tab: { id: 11 }, frameId: 4 });
    await listeners.command("toggle", { id: 11, url: "https://example.com/framed", active: true, windowId: 1 });
    assert.deepEqual(calls.messages.map(m => [m.frameId, m.message.type]), [[4, "toggle"], [0, "toggle"]]);
    assert.equal(calls.styles.length, 0);
    assert.equal(calls.injected.length, 0);
    assert.equal(calls.fetches.length, 0);
    assert.deepEqual(plain(calls.badges.at(-1)), { tabId: 11, text: "" });
  }

  // Extension PDF viewer keeps using its existing control port.
  {
    const { calls, listeners, pdfViewerURL } = setup();
    let viewerMessage;
    let disconnected = false;
    const client = {
      name: "pdf-controls",
      sender: { id: EXTENSION_ID, url: pdfViewerURL + "?source=https%3A%2F%2Fexample.com%2Fpaper.pdf", tab: { id: 10 } },
      postMessage(message) { viewerMessage = message; },
      onDisconnect: { addListener(fn) { this.fn = fn; } },
      disconnect() { disconnected = true; },
    };
    listeners.runtimeConnect(client);
    const tab = { id: 10, url: pdfViewerURL + "?source=https%3A%2F%2Fexample.com%2Fpaper.pdf", active: true, windowId: 1 };
    await listeners.command("toggle", tab);
    assert.deepEqual(plain(viewerMessage), { type: "toggle" });
    assert.equal(calls.messages.length, 0);
    assert.equal(calls.injected.length, 0);
    assert.equal(calls.fetches.length, 0);
    assert.equal(disconnected, false);
  }

  // Web PDF documents still open in the packaged PDF.js viewer.
  {
    const { calls, listeners, pdfViewerURL } = setup();
    const tab = { id: 12, url: "https://example.com/paper.pdf#page=2", active: true, windowId: 1 };
    await listeners.command("toggle", tab);
    assert.equal(calls.fetches.length, 0, ".pdf extension is recognized without a HEAD request");
    assert.equal(calls.injected.length, 0);
    assert.equal(calls.styles.length, 0);
    assert.equal(calls.updates.length, 1);
    assert.equal(calls.updates[0].tabId, 12);
    assert.equal(calls.updates[0].details.url, pdfViewerURL + "?source=" + encodeURIComponent(tab.url) + "&play=1#page=2");
    assert.deepEqual(plain(calls.badges.at(-1)), { tabId: 12, text: "" });
  }

  // Navigation during the asynchronous PDF probe must cancel activation before
  // injection or playback can touch the replacement document.
  {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const fetchCalls = [];
    const { calls, listeners } = setup({
      fetchImpl: async (target, options) => {
        fetchCalls.push({ target, options });
        await gate;
        return { headers: { get: name => name.toLowerCase() === "content-type" ? "text/html; charset=UTF-8" : null } };
      },
    });
    const tab = { id: 21, url: "https://example.com/before", active: true, windowId: 1 };
    const pending = listeners.command("toggle", tab);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(fetchCalls.length, 1);
    listeners.tabUpdated(21, { status: "loading", url: "https://example.com/after" });
    release();
    await pending;
    assert.equal(calls.styles.length, 0, "stale activation does not inject CSS into replacement page");
    assert.equal(calls.injected.length, 0, "stale activation does not inject scripts into replacement page");
    assert.deepEqual(calls.messages.map(m => [m.tabId, m.message.type, m.frameId]), [[21, "toggle", 0]]);
    assert.equal(calls.badges.length, 0, "stale activation does not update replacement page badge");
    assert.equal(calls.titles.length, 0);
    assert.equal(calls.updates.length, 0);
  }

  // Navigation during on-demand injection stops the remaining scripts and
  // never sends the activation message to the new document.
  {
    let listeners;
    const harness = setup({
      onInjected(tabId, details) {
        if (details.file === "text.js") listeners.tabUpdated(tabId, { status: "loading", url: "https://example.com/after" });
      },
    });
    listeners = harness.listeners;
    const { calls } = harness;
    const tab = { id: 22, url: "https://example.com/before", active: true, windowId: 1 };
    await listeners.command("toggle", tab);
    assert.deepEqual(calls.injected.map(c => c.details.file), ["text.js"]);
    assert.deepEqual(calls.messages.map(m => [m.frameId, m.message.type]), [[0, "toggle"]]);
    assert.equal(calls.badges.length, 0);
    assert.equal(calls.titles.length, 0);
  }

  // Context-menu actions still carry their selection/type through the same
  // delivery path.
  {
    const { calls, listeners } = setup({ receivers: ["13:0"] });
    const tab = { id: 13, url: "https://example.com/article", active: true, windowId: 1 };
    await listeners.menu({ menuItemId: "read-selection", frameId: 0, selectionText: "selected words" }, tab);
    assert.deepEqual(plain(calls.messages.at(-1)), { tabId: 13, message: { type: "read-selection" }, frameId: 0 });
    assert.equal(calls.injected.length, 0);
    assert.equal(calls.fetches.length, 0);
  }

  // The menu must never act on unrelated text in the top-level document.
  {
    const { calls, listeners } = setup({ receivers: ["16:0"] });
    await listeners.menu({ menuItemId: "read-selection", frameId: 7, selectionText: "selected words" },
      { id: 16, url: "file:///tmp/framed.html" });
    assert.deepEqual(calls.messages.map(m => [m.frameId, m.message.type]), [
      [7, "read-selection"], [0, "reader-ready"], [7, "read-selection"],
    ]);
    assert.deepEqual(calls.styles.map(c => c.details.frameId), [7]);
  }

  // Navigation between frame attempts must also suppress top-level fallback.
  {
    const { calls, listeners } = setup({ receivers: ["17:0"] });
    listeners.runtimeMessage({ type: "frame" }, { tab: { id: 17 }, frameId: 3 });
    const pending = listeners.action({ id: 17, url: "file:///tmp/before.html" });
    listeners.tabUpdated(17, { status: "loading" });
    await pending;
    assert.deepEqual(calls.messages.map(m => m.frameId), [3]);
    assert.equal(calls.styles.length, 0);
    assert.equal(calls.badges.length, 0);
  }

  // Concurrent first-use requests share the same script installation.
  {
    const { calls, listeners } = setup();
    const tab = { id: 18, url: "file:///tmp/example.html" };
    await Promise.all([listeners.action(tab), listeners.command("toggle", tab)]);
    assert.equal(calls.styles.length, 1);
    assert.deepEqual(calls.injected.map(c => c.details.file), manifest.content_scripts[0].js);
    assert.equal(calls.fetches.length, 0);
  }

  // PDFs without a .pdf suffix retain the selection and page when redirected.
  {
    const { calls, listeners, pdfViewerURL } = setup({ pdfContentType: "application/pdf; charset=binary" });
    const tab = { id: 19, url: "https://example.com/download#page=3" };
    await listeners.menu({ menuItemId: "read-selection", selectionText: "one & two" }, tab);
    assert.equal(calls.injected.length, 0);
    assert.equal(calls.fetches.length, 1);
    assert.equal(calls.updates.length, 1);
    const url = new URL(calls.updates[0].details.url);
    assert.ok(url.href.startsWith(pdfViewerURL + "?"));
    assert.equal(url.searchParams.get("source"), tab.url);
    assert.equal(url.searchParams.get("selection"), "one & two");
    assert.equal(url.hash, "#page=3");
  }

  // If browser permission is unavailable, report the existing error badge
  // instead of falling through to another page or service.
  {
    const { calls, listeners } = setup({ failInjection: true });
    const tab = { id: 14, url: "file:///tmp/readaloud-fixture.html", active: true, windowId: 1 };
    await listeners.command("toggle", tab);
    assert.equal(calls.fetches.length, 0);
    assert.equal(calls.updates.length, 0);
    assert.deepEqual(plain(calls.badges.at(-1)), { tabId: 14, text: "!" });
    assert.deepEqual(plain(calls.titles.at(-1)), { tabId: 14, title: "Open or reload a web page to read aloud." });
  }

  // Non-HTML pages remain unsupported without attempting injection.
  {
    const { calls, listeners } = setup();
    await listeners.command("toggle", { id: 15, url: "about:blank", active: true, windowId: 1 });
    assert.equal(calls.injected.length, 0);
    assert.equal(calls.styles.length, 0);
    assert.equal(calls.fetches.length, 0);
    assert.deepEqual(plain(calls.badges.at(-1)), { tabId: 15, text: "!" });
  }

  // Preserve the shortcut and keep file access temporary via activeTab rather
  // than requesting persistent access to local files.
  assert.equal(manifest.commands.toggle.suggested_key.mac, "Command+Shift+U");
  assert.equal(manifest.commands.toggle.suggested_key.default, "Ctrl+Shift+U");
  assert.ok(manifest.permissions.includes("activeTab"));
  assert.ok(manifest.content_scripts[0].matches.includes("file:///*"));
  assert.ok(!manifest.permissions.includes("file:///*"));
  assert.ok(!manifest.permissions.includes("<all_urls>"));
  console.log("Background activation: event-tab routing, on-demand HTML/file injection, frame fallback, PDF and menu workflows preserved.");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
