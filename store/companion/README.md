# Read Aloud Companion

Use this desktop helper with the matching Firefox or Zen add-on by bxff. Install Microsoft Edge and Python 3.10 or later first. Open Edge once to finish its setup. Extract this entire archive, open a terminal in the extracted directory, and run the command for your system.

- macOS — `python3 install.py`
- Windows — `py -3 install.py`

The installer registers a per-user native messaging host for this add-on. It requires no administrator access. Keep Python installed. To uninstall, close your reading sessions and run the same command with `--remove`, then remove the add-on in the browser.

Select a word on an HTML page and press Cmd+Shift+U on Mac or Ctrl+Shift+U on Windows. You can also click the toolbar button. The helper opens an Edge tab. Click **Allow and play** to start sharing text for this reading session. Keep the tab open and return to the original page for highlighting and controls. Use the shortcut again to pause or resume. To read only the selection, use **Read aloud selection** from the context menu. Close the toolbar before starting another selection.

The helper serves a temporary player on this computer. The player uses Edge online voices, which send text to Microsoft. This includes local HTML and text following the selected word. Avoid confidential content. Choose **Stop sharing** in Edge or close the reader to end the session. Closing the reader cannot retract text already sent. An ordinary Edge tab can leave local browsing history. No account, API key, provider import, browser preference change or unsigned permanent extension is needed by this helper.
