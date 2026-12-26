const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../extension/reader.js"), "utf8");

function setup({ selection = null, pdf = false } = {}) {
  const listeners = {};
  const events = { toolbars: 0, models: [], hints: [] };
  const range = selection ? { toString: () => "selected words", getClientRects: () => [] } : null;
  let removedRanges = 0;
  const port = {
    postMessage() {},
    disconnect() {},
    onMessage: { addListener() {} },
    onDisconnect: { addListener() {} },
  };
  const context = {
    pdfView: pdf ? {
      point: () => ({ block: { index: 1 }, kind: "menu-point" }),
      model: (point, selectedRange) => {
        events.models.push({ point, range: selectedRange });
        return { blocks: [{ text: "first block" }, { text: "second block" }], location: [selectedRange ? 0 : 1, 0] };
      },
      paint() {},
      clear() {},
    } : null,
    hostedToolbar: undefined,
    readerToolbar() {
      events.toolbars++;
      return { setState() {}, message() {}, remove() {}, setVoices() {}, dismissOptions() { return false; } };
    },
    readerSpeed: { nearest: () => 1 },
    readerText: {
      pointAt: (x, y) => ({node: {isConnected: true}, offset: x + y}),
      collect(root, range) { events.models.push({ root, range }); return [{text: "document text"}]; },
      locate(blocks, point) { events.models.at(-1).point = point; return [0, 0]; },
    },
    browser: {
      runtime: { connect: () => port, onMessage: {addListener(fn) { listeners.message = fn; }} },
      storage: { local: { get: async () => ({}), set() {} } },
    },
    document: {
      documentElement: { lang: "en", append(hint) { events.hints.push(hint.textContent); } },
      createElement: () => ({dataset: {}, style: {}, setAttribute() {}, remove() {}}),
      addEventListener(type, handler) { listeners[type] = handler; },
      body: {},
      querySelector() { return null; },
      getSelection() {
        return {
          rangeCount: selection ? 1 : 0,
          isCollapsed: !selection,
          getRangeAt: () => ({ cloneRange: () => range }),
          removeAllRanges() { removedRanges++; },
        };
      },
    },
    window: { addEventListener() {} },
    navigator: { language: "en" },
    setTimeout: () => 0,
    clearTimeout() {},
    CSS: { highlights: new Map() },
  };
  context.getSelection = context.document.getSelection;
  vm.createContext(context);
  vm.runInContext(source + ";globalThis.controller=readerController", context);
  return { context, listeners, events, range, getRemovedRanges: () => removedRanges };
}

async function run() {
  // A selection action whose selection disappeared before lazy injection must
  // fail closed rather than falling back to reading the whole document.
  {
    const { context, events } = setup();
    context.controller.activate({ type: "read-selection" });
    assert.match(events.hints[0], /Select the text again/);
    assert.equal(events.toolbars, 0);
    assert.equal(events.models.length, 0);
  }

  // First-use "read aloud from here" after lazy injection has no click point;
  // do not start from the beginning of the document.
  {
    const { context, events } = setup();
    context.controller.activate({ type: "read-here" });
    assert.match(events.hints[0], /Right-click a word/);
    assert.equal(events.toolbars, 0);
    assert.equal(events.models.length, 0);
  }

  // A normal context-menu click still starts at the captured menu point.
  {
    const { context, listeners, events } = setup();
    listeners.contextmenu({ isTrusted: true, target: {}, clientX: 10, clientY: 20 });
    context.controller.activate({ type: "read-here" });
    assert.equal(events.toolbars, 1);
    assert.equal(events.models[0].point.offset, 30);
    listeners.message({ type: "read-here" });
    assert.equal(events.models.length, 1, "a previous click cannot be reused");
  }

  // The PDF viewer dispatches directly to the same controller.
  {
    const { context, listeners, events } = setup({ pdf: true });
    listeners.contextmenu({ isTrusted: true, target: {}, clientX: 10, clientY: 20 });
    context.controller.activate({ type: "read-here" });
    assert.deepEqual(events.models[0].point, { block: { index: 1 }, kind: "menu-point" });
  }

  // A live selection still reads the selection.
  {
    const { context, events, range, getRemovedRanges } = setup({ selection: true });
    context.controller.activate({ type: "read-selection" });
    assert.equal(events.toolbars, 1);
    assert.equal(events.models[0].range, range);
    assert.equal(events.hints.length, 0);
    assert.equal(getRemovedRanges(), 1);
  }

  // Plain keyboard toggle without a prior point keeps its existing behavior of
  // starting at the document beginning.
  {
    const { context, events } = setup();
    context.controller.activate({ type: "toggle" });
    assert.equal(events.toolbars, 1);
    assert.equal(events.models.length, 1);
    assert.equal(events.models[0].point, undefined);
  }

  console.log("Reader menu actions: fail closed without a selection or click point; valid selection, menu point, and keyboard toggle still work.");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
