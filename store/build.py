"""Build the release archives with Python 3.10+ and no network access."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "dist"
EXT = ROOT / "extension"


def archive(filename, files):
    OUT.mkdir(exist_ok=True)
    with ZipFile(OUT / filename, "w") as z:
        for name, data in sorted(files.items()):
            item = ZipInfo(name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            z.writestr(item, data, compress_type=ZIP_DEFLATED)
    print(OUT / filename)


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise RuntimeError("Shared reader changed. Check release integration: " + old)
    return text.replace(old, new)


def addon():
    files = {name: (HERE / "addon" / name).read_bytes() for name in ["background.js", "manifest.json"]}
    for name in ["text.js", "highlight.css", "icon.svg"]:
        files[name] = (EXT / name).read_bytes()
    # Share the original toolbar and reader, without an editable provider or an iframe bridge.
    toolbar = (EXT / "toolbar.js").read_text()
    toolbar = replace_once(toolbar, '''  const configure = add("button", panel, "configure", "Configure speech API…");
  configure.onclick = () => browser.runtime.sendMessage({type:"speech-settings"});''', "")
    files["toolbar.js"] = toolbar
    reader = (EXT / "reader.js").read_text()
    reader = replace_once(reader, "bar = readerToolbar({", "bar = createReaderBar({")
    reader = reader.replace(" || event.target === hostedToolbar?.el", "")
    # A selection bounded by elements (e.g. Select All) starts at its first
    # intersecting text node. Comparing with its end skips the selected words.
    reader = replace_once(reader, '''      const contents = document.createRange();
      contents.selectNodeContents(node);
      if (contents.compareBoundaryPoints(Range.END_TO_START, range) > 0)''',
                          "      if (range.intersectsNode(node) && node.data.trim())")
    reader = replace_once(reader, 'v.provider === "System"', 'v.provider === "Edge"')
    reader = replace_once(reader, 'v.name === "Samantha"', 'v.name.includes(" Aria Online")')
    reader = replace_once(reader, "Choose a voice or configure a speech service in Voice Options.",
                          "No online Edge voices available.")
    reader = replace_once(reader, 'if (event.kind === "voices") {',
                          'if (event.kind === "connecting") {bar.message("Connecting to Edge…", true); return;}\n    if (event.kind === "voices") {')
    reader = replace_once(reader, "Choose a voice in Voice Options, then press Play.",
                          "Edge did not respond. Check the helper and Edge extension, then reopen the reader.")
    files["reader.js"] = reader
    return files


def companion():
    files = {name: (HERE / "companion" / name).read_bytes()
             for name in ["host.py", "install.py", "README.md", "edge/manifest.json", "edge/player.js", "edge/icon.png"]}
    worker = (ROOT / "connector-macos/worker.js").read_text()
    # Reuse the tested speech state machine only. The Edge extension owns playback.
    engine, sep, _ = worker.partition('if(typeof module!=="undefined"')
    if not sep or "function createReader(" not in engine:
        raise RuntimeError("Unexpected worker format")
    files["edge/speech.js"] = engine[engine.index("function createReader("):]
    return files


if __name__ == "__main__":
    archive("read-aloud-companion-1.1.0.zip", addon())
    archive("desktop-helper-1.1.0.zip", companion())
    sources = [HERE / "build.py", ROOT / "connector-macos/worker.js",
               *[EXT / name for name in ["text.js","toolbar.js","reader.js","highlight.css","icon.svg"]],
               *[HERE / "addon" / name for name in ["manifest.json", "background.js"]],
               *[HERE / "companion" / name for name in companion() if name != "edge/speech.js"]]
    archive("review-source-1.1.0.zip", {**{str(f.relative_to(ROOT)): f.read_bytes() for f in sources},
          "BUILD.txt": "From the extracted root, run python3 store/build.py using Python 3.10+ (standard library only). Compare unpacked files in store/dist with the submission. No dependency download or network needed.\n"})
