# Read Aloud Companion by bxff

## Summary

Read HTML from a selected word with highlighting. Requires the desktop helper and Microsoft Edge. Online voices send reading text to Microsoft.

## Description

Listen to web pages and local HTML in Firefox or Zen on desktop. Follow the current word and line, click a word to jump, move between paragraphs, and adjust voice and speed.

Requires Microsoft Edge, Python 3.10 or later and the separate [desktop helper](https://github.com/bxff/zen-read-aloud-edge/releases/tag/companion-v1.0.0). Extract the helper and follow its README before you start. No provider configuration or API key is needed. This independent add-on is unaffiliated with Microsoft or Mozilla.

Select a word and press Cmd+Shift+U on Mac or Ctrl+Shift+U on Windows, or use the extension button. In Edge, choose Allow and play, leave the player tab open, and return to the original page. Press the shortcut again to pause or resume. To hear only a selection, right-click it and choose Read aloud selection.

An online voice sends text to Microsoft for speech, including local HTML and text following your selected starting word. Allow only material you can share. With each new reading session, you can decline before any reading text leaves the add-on. Stop sharing in Edge or close the reader to end the session.

This edition supports main-frame HTML on macOS and Windows. It needs an internet connection and an available Microsoft online natural voice. It does not read PDFs, embedded frames, browser settings pages or other restricted pages. If your shortcut is already assigned, use Manage Extension Shortcuts in the add-ons manager.

## Submission fields

- Category — Accessibility
- Support — https://github.com/bxff/zen-read-aloud-edge/issues
- License — All Rights Reserved for this edition. The package contains the project's own code and icon.
- Platform — Desktop. Select macOS and Windows where offered.
- Privacy — Use the full text in PRIVACY.md.
- Data — Website content, required. Native messaging is integral to every reading session.

## Notes for reviewers

This is a self-contained WebExtension with a separately installed native companion. The extension injects packaged scripts into the main frame only on a user command using activeTab. Menus provides selection-only reading. Storage holds voice and rate. Native messaging talks only to com.bxff.readaloud. The helper opens a normal Edge tab on 127.0.0.1 for one session. That tab runs the helper's local scripts, uses the browser Web Speech API after an explicit click, and plays the audio in Edge. The extension never imports or evaluates code from the helper. No credentials are needed.

Build with Python 3.10+ from the source ZIP using python3 store/build.py. The helper ZIP is in store/dist. Extract it and run python3 install.py on Mac or py -3 install.py on Windows. Initialize Microsoft Edge first. Test with a two-paragraph HTML file or https://example.com. Start at a selected word and first choose Cancel in the player. No text should play. Close the toolbar, repeat, choose Allow and play and return to the source tab. Check highlighting and pause/resume. Test Read aloud selection separately. Stop sharing and close the reader. Uninstall the helper with the same installer and --remove.
