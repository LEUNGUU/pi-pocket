# Pocket

A phone interface for [Pi Roam](https://pi.dev/roam). Open your Pi on a phone and your sessions are a chat list, with everything you use often within a thumb's reach. On a desktop nothing changes.

<img src="docs/recent.png" width="280" alt="The list of recent sessions, with a question waiting to be answered at the top">

## Install

Needs Pi Roam 1.12 or newer.

```sh
pi-roam plugin install git:github.com/LEUNGUU/pi-pocket
```

Or in Pi Roam: **Plugins → Add plugin**, and paste the repository's address. Then open your Pi on your phone.

## What it does

- **One list.** Every project's sessions by when they were last active, or folded by project. Round icons are sessions, square ones projects.
- **What waits for you comes first.** A question with a few short choices is answered right in the list.
- **Back** is at the bottom left, a swipe to the right anywhere in the chat, or your phone's own Back.
- **Long-press a session** to pin, rename or archive it. Archiving can be undone for a few seconds.
- **Search** finds names, projects and what was said.
- **Not for you today?** *Me → Switch to the full interface*. A chat icon in the title bar brings you back.

It speaks English and Simplified Chinese, and follows your device's settings for less motion, less transparency and more contrast.

## Good to know

- It takes over only on a narrow screen used by touch. Settings, documents and other pages without a phone version open as they always did.
- The chat itself and the new session screen are Pi Roam's own, so other plugins' additions to them still work.
- Pins are shared with the full interface. For that, and for its link to the Plugins page, it uses two names internal to Pi Roam (`pi.coding.pinned`, `pi.chrome.plugins`), which may change.
- Through Radius on a phone, the machine icon at the top left is Radius's own. Pocket uses the space beside it.

This is a community plugin, not made by Earendil.

## Develop

```sh
npm install --ignore-scripts
npm run check
npm test
npm run test:page   # needs Chrome: set CHROMIUM_BIN if it isn't found
```

## License

[MIT](LICENSE)
