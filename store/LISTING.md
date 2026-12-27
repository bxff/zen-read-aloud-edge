# Read Aloud Companion by bxff

## Summary

Read HTML from a word with highlighting. Requires the desktop helper and companion Edge extension. Reading sends text to Microsoft immediately.

## Description

Listen to web pages and local HTML in Firefox or Zen on desktop. Follow the current word and line, click a word to jump, move between paragraphs, and adjust voice and speed.

Requires Microsoft Edge, Python 3.10 or later, the matching Edge extension and the [desktop helper](https://github.com/bxff/zen-read-aloud-edge/releases/tag/companion-v1.1.0). Extract the helper and follow its README before you start. No provider configuration or API key is needed. This independent add-on is unaffiliated with Microsoft or Mozilla.

Select a word and press Cmd+Shift+U on Mac or Ctrl+Shift+U on Windows, or use the extension button. Reading starts immediately, with no player tab or extra confirmation. Press the shortcut again to pause or resume. To hear only a selection, right-click it and choose Read aloud selection.

An online voice sends text to Microsoft for speech, including local HTML and text following your selected starting word. Only start reading material you can share. Press Escape or close the reader to stop.

This edition supports main-frame HTML on macOS and Windows. It needs an internet connection and an available Microsoft online natural voice. It does not read PDFs, embedded frames, browser settings pages or other restricted pages. If your shortcut is already assigned, use Manage Extension Shortcuts in the add-ons manager.

## Submission fields

- Category — Language Support
- Support — https://github.com/bxff/zen-read-aloud-edge/issues
- License — All Rights Reserved for this edition. The package contains the project's own code and icon.
- Platform — Desktop. Select macOS and Windows where offered.
- Privacy — Use the full text in PRIVACY.md.
- Data — Website content, required. Native messaging is integral to every reading session.

## Notes for reviewers

This is a self-contained WebExtension with a separately installed native companion. The extension injects packaged scripts into the main frame only on a user command using activeTab. Menus provides selection-only reading. Storage holds voice and rate. The Firefox add-on and the Edge companion each use native messaging with com.bxff.readaloud.direct. The local helper relays commands and timing between the two native hosts using authenticated loopback. The Edge extension uses chrome.tts to speak with Microsoft online voices. The reader relies on Firefox’s required websiteContent installation permission. The only trigger for reading is a user command. Neither extension loads remote code. No credentials are needed.

Build with Python 3.10+ from the source ZIP using python3 store/build.py. The helper ZIP is in store/dist. Extract it and run python3 install.py on Mac or py -3 install.py on Windows. Use the matching Edge extension from the extracted edge folder in an isolated test profile. Test with a two-paragraph HTML file or https://example.com. Verify opening the document alone does not start playback. Select a word, click the Firefox toolbar button and verify speech and highlighting begin at that word. Pause and resume with the shortcut. Press Escape and repeat. Test Read aloud selection separately. Remove the Edge extension and uninstall the helper with the same installer and --remove.
