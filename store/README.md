# Read Aloud Companion

This edition reads main-frame HTML in Firefox and Zen using Microsoft online natural voices in an installed copy of Edge. The extension and desktop helper have separate IDs from the older build. The release contains no PDF viewer, provider import, user scripting, system-voice engine or direct cloud speech client.

## For listeners

Use this edition with the matching Mozilla-signed add-on. The desktop helper alone cannot start reading. Keep signature verification enabled. Follow the [helper setup instructions](companion/README.md) and read the [privacy notice](PRIVACY.md) before using it. If another extension uses the same shortcut, choose a different key in Manage Extension Shortcuts.

## For maintainers and reviewers

Run `python3 store/build.py` from the repository root with Python 3.10 or newer. The build uses only the standard library. It collects an explicit set of files, adapts the shared reader for this edition and copies the speech state machine from the original worker. There are no downloaded dependencies. The three archives in `store/dist` are the Mozilla upload, the separately installed helper, and the source archive for reviewers. Extracting the source archive and running the same command reproduces the files.

Use `node tests/store-companion.cjs`, `node tests/store-player.cjs` and `node tests/store-selection.cjs` after building. Validate the add-on with `npx --yes addons-linter@10.18.0 store/dist/read-aloud-companion-1.0.0.zip`. The [listing and reviewer notes](LISTING.md) document the manual checks. For local development use a temporary add-on in a fresh profile. The root XPI and the older connector installers belong to a different build.

## Distribution considerations

[Zen supports Firefox Add-ons](https://docs.zen-browser.app/user-manual/extensions). Mozilla's [add-on policies](https://extensionworkshop.com/documentation/publish/add-on-policies/) apply to both listed and self-distributed signed extensions. They require packaged code, limited permissions and disclosure of data sent through native messaging. A user-script manager can manage scripts for websites under specific conditions. That exception does not permit remote changes to an extension itself. The original provider JSON described requests and responses as data. This release omits that mechanism entirely.

Microsoft [documents its online voices for web apps running inside Edge](https://blogs.windows.com/msedgedev/2019/08/14/cloud-powered-voices-microsoft-edge-chromium/). The desktop companion opens an ordinary tab, waits for a user click and runs Web Speech there. It does not extract audio, redistribute Edge, copy Microsoft service tokens or override autoplay policy. [Edge license terms](https://explore.microsoft.com/edge/terms) distinguish Windows from non-Windows and restrict separate use of browser features. The documentation describes the API but does not give a specific legal opinion on this cross-browser companion. Review applicable [Microsoft service terms](https://www.microsoft.com/en-us/servicesagreement) and the [Mozilla distribution agreement](https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/) before submission. Passing automated validation does not establish licensing rights or store approval.
