# Read Aloud for Zen

Read pages with system voices or voices from your installed Microsoft Edge, with word highlighting.

1. Install [Microsoft Edge](https://www.microsoft.com/edge) and Python 3.
2. Run `connector-windows/Install-Windows.bat` or `connector-macos/Install.command`.
3. In Zen's `about:config`, set `xpinstall.signatures.required` to `false`. In `about:addons`, open the gear menu and choose **Install Add-on From File** for `Read-Aloud-Core.xpi`.
4. Import `Aria-provider.json` in Read Aloud > Voice Options > Configure speech API.

Select a word and press `Cmd+Shift+U` on macOS or `Ctrl+Shift+U` on Windows to continue reading from there. Online voices send reading text to Microsoft. The Zen setting permits other unsigned add-ons, so install only ones you trust.

## Update to 1.8.4

Install the new `Read-Aloud-Core.xpi` over the existing add-on. On local HTML pages, select a word and use the shortcut or toolbar button. If Firefox has not loaded the reader, the extension uses temporary access to the active tab. It keeps your voice settings and does not enable persistent access to local files.

If the reader loads after you open the context menu, it can’t tell which word you clicked. Follow the prompt to right-click the word again. If a selection disappears, the reader asks you to reselect it.

## Update to 1.8.3

Re-run the connector installer and install the new `Read-Aloud-Core.xpi` over the existing add-on (refresh the page afterward). Online native voices now combine nearby short text blocks into fewer requests, and transient failures recover from the last reported word with bounded retries. A repeated word during recovery is preferable to skipping an unheard word. Sustained network loss can still interrupt online voices; select a local system voice for offline reading.

If online speech times out before any audio starts, re-run the connector installer to update the native worker (the extension XPI does not need reinstalling).

Offline regression checks (Node.js):

```sh
node tests/worker-recovery.cjs
node tests/reader-batch.cjs
node tests/background-activation.cjs
node tests/reader-menu.cjs
```
