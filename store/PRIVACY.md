# Read Aloud Companion privacy notice

This notice covers version 1.0.0 of Read Aloud Companion by bxff and its desktop helper.

When you use a command, the add-on reads text in the main HTML document of your active tab. It can also read a local HTML file you open. A selected word starts continuous reading from that word. **Read aloud selection** in the context menu limits reading to the selection.

The add-on opens a local player in your installed Microsoft Edge through its desktop helper. Before you choose **Allow and play**, the player checks voice availability and communicates with the helper, but the add-on sends no reading text to the helper. If you cancel, the session ends. You can decline every time.

After approval, the add-on sends passages of up to 900 UTF-16 code units, a voice identifier, playback speed and playback commands to the helper on your computer. It passes them to the Edge tab through a temporary loopback connection. Edge uses Microsoft online voices and sends reading text to Microsoft for speech synthesis. This can include sensitive content and text after your selection. Only read material you have permission to share. See [Microsoft’s Edge privacy documentation](https://learn.microsoft.com/microsoft-edge/privacy-whitepaper#read-aloud) and [Microsoft’s Privacy Statement](https://privacy.microsoft.com/privacystatement).

Voice names, language, timing and playback status return to the add-on. The add-on does not send the original page address, file path, credentials or browsing history as separate fields. A passage can itself contain such details. The add-on and helper do not save reading text, record audio, sell data, collect analytics or send data to a developer server. Your normal Edge profile may record the local player address in history. Browser settings, installed extensions and Microsoft services have their own data practices.

The add-on saves voice and speed locally in your browser profile. Change them in Voice Options or remove the add-on to clear its local settings. Pause suspends playback. To end sharing, use **Stop sharing**, close the Edge player, close the reading toolbar, or leave the source page. Already submitted text cannot be recalled. Starting another session requires fresh approval.

For support, use [the project issue tracker](https://github.com/bxff/zen-read-aloud-edge/issues). Issues are public. Do not post private text, file paths or session links.
