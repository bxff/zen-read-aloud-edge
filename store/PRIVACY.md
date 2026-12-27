# Read Aloud Companion privacy notice

This notice covers version 1.1.0 of Read Aloud Companion by bxff, its desktop helper and the matching Edge extension.

When you start reading, the Firefox or Zen add-on reads the main HTML document in the active tab. A selected word starts continuous reading from that point. **Read aloud selection** in the context menu limits reading to the selection. Opening a page alone does not start reading.

**Starting playback sends text to Microsoft immediately.** This includes local HTML and may include sensitive content or text after the selected word. Only read material you have permission to share. Firefox displays the required website content permission during installation. There is no additional prompt when you start reading.

The add-on sends passages of up to 900 UTF-16 code units, voice identifier, speed and playback commands to a native helper on your computer. Two native messaging processes communicate through an authenticated local loopback connection. The Edge extension uses the Edge text-to-speech API with Microsoft online voices. Microsoft receives text for speech synthesis. See [Microsoft’s Edge privacy documentation](https://learn.microsoft.com/microsoft-edge/privacy-whitepaper#read-aloud) and [Microsoft’s Privacy Statement](https://privacy.microsoft.com/privacystatement).

Voice names, language, word timing and playback status return to the reader. The helper stores local connection information in your user profile. The add-ons and helper do not store reading text, record audio, sell data, collect analytics or send data to a developer server. They do not send the page address, file path, credentials or browsing history as separate fields. A passage may itself contain such details. The Edge extension has no page access. Browser settings and Microsoft services have their own data practices.

Voice and speed settings stay in the Firefox or Zen profile. Change them in Voice Options or remove the add-on to clear them. Pause suspends playback. To end sharing, close the toolbar, leave the source page or click the companion button in Edge. Already submitted text cannot be recalled.

For support, use [the project issue tracker](https://github.com/bxff/zen-read-aloud-edge/issues). Issues are public. Do not post private text or file paths.
