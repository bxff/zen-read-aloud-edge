# Read Aloud Companion

This edition reads main-frame HTML in Firefox and Zen using Microsoft online natural voices in an installed copy of Edge. The extension and desktop helper have separate IDs from the older build. The release contains no PDF viewer, provider import, user scripting, system-voice engine or direct cloud speech client.

## For listeners

Use this edition with the matching Mozilla-signed add-on. The matching Edge extension and desktop helper are both required. A reading command immediately sends text to Microsoft through Edge. Keep signature verification enabled. Follow the [helper setup instructions](companion/README.md) and read the [privacy notice](PRIVACY.md) before using it. If another extension uses the same shortcut, choose a different key in Manage Extension Shortcuts.

## For maintainers and reviewers

Run `python3 store/build.py` from the repository root with Python 3.10 or newer. The build uses only the standard library. It collects an explicit set of files, adapts the shared reader for this edition and copies the speech state machine from the original worker. There are no downloaded dependencies. The three archives in `store/dist` are the Mozilla upload, the separately installed helper, and the source archive for reviewers. Extracting the source archive and running the same command reproduces the files.

Use `node tests/store-companion.cjs`, `node tests/store-player.cjs` and `node tests/store-selection.cjs` after building. Validate the add-on with `npx --yes addons-linter@10.18.0 store/dist/read-aloud-companion-1.1.0.zip`. The [listing and reviewer notes](LISTING.md) document the manual checks. For local development use a temporary add-on in a fresh profile. The root XPI and the older connector installers belong to a different build.

## Distribution considerations

[Zen supports Firefox Add-ons](https://docs.zen-browser.app/user-manual/extensions). Mozilla's [add-on policies](https://extensionworkshop.com/documentation/publish/add-on-policies/) apply to both listed and self-distributed signed extensions. They require packaged code, limited permissions and disclosure of data sent through native messaging. A user-script manager can manage scripts for websites under specific conditions. That exception does not permit remote changes to an extension itself. The original provider JSON described requests and responses as data. This release omits that mechanism entirely.

Microsoft [supports the tts extension API in Edge](https://learn.microsoft.com/microsoft-edge/extensions-chromium/developer-guide/api-support). The Edge component uses this API from its own service worker. It does not extract audio, redistribute Edge, copy Microsoft service tokens or override autoplay policy. [Edge license terms](https://explore.microsoft.com/edge/terms) distinguish Windows from non-Windows and restrict separate use of browser features. The documentation describes the API but does not give a specific legal opinion on this cross-browser companion. Review applicable [Microsoft service terms](https://www.microsoft.com/en-us/servicesagreement) and the [Mozilla distribution agreement](https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/) before submission. Passing automated validation does not establish licensing rights or store approval.


Version 1.1 uses a new native host name so an existing 1.0 installation cannot switch its sharing behavior through a helper update. Do not replace the 1.0 release assets. The Edge manifest pins the development ID. Before public deployment verify the Edge distribution ID against the installer allowlist, publish the Edge component and update the Mozilla listing and privacy notice together.
