# Read Aloud Companion 1.1

Starting a reading command immediately sends passages to Microsoft through Edge online voices. This includes local HTML and text after your selected word. Only use it for material you can share. There is no additional confirmation in the reader.

## Setup

This version requires Python 3.10+, Microsoft Edge, the matching Firefox or Zen add-on and the Read Aloud Companion for Edge extension. The 1.0 helper cannot handle direct playback. The two versions register separate native hosts.

1. Extract this archive. From that directory run `python3 install.py` on macOS or `py -3 install.py` on Windows. This registers the native helper for the current user. Leave Python installed.
2. Install Read Aloud Companion for Edge in the Edge profile you use for playback. For development, the extracted `edge` folder is the unpacked extension. Use an isolated development profile with Load unpacked. Keep the folder in place. The installer does not change your browser settings or install an extension automatically.
3. With the matching Firefox or Zen add-on installed, select a word on a web page or local HTML file. Press Cmd+Shift+U on Mac or Ctrl+Shift+U on Windows, or click the toolbar button. Reading starts at that word and continues through the document. To hear just a selection, right-click and choose **Read aloud selection**.

## Controls

Use the shortcut again to pause or resume. Change voice and speed from the reading toolbar. Press Escape, close the reader, or leave the page to stop. The companion button in Edge also stops playback. Text already sent cannot be recalled.

If no voices appear, check that you installed both components, started Edge with the extension enabled and have an internet connection. Restart Edge after changing the native helper. No API key is needed.

To uninstall, close the reader, remove the Edge extension and run the installer again with `--remove`. Remove the Firefox add-on separately to clear its settings.
