# Keep Awake — Always Active Window

A lightweight, stealthy Manifest V3 Chrome/Edge extension that keeps a selected tab/window appearing active, visible, and focused—even when you switch tabs, minimize the browser, or work in other applications.

Built by **Yuvi**.

---

## Features

- **Page Visibility & Focus Override**  
  Runs in the page's `MAIN` world at `document_start` (`all_frames: true`) to keep `document.hidden` as `false`, `document.visibilityState` as `'visible'`, and `document.hasFocus()` returning `true`.
- **Event Interception**  
  Blocks `visibilitychange`, `webkitvisibilitychange`, `mozvisibilitychange`, `freeze`, window/document-level `blur` & `focusout`, and viewport `mouseleave` & `mouseout` in the capture phase—without breaking internal form inputs or dropdowns.
- **Background `requestAnimationFrame` Fallback**  
  Falls back to `setTimeout` when the tab is natively hidden so animations and timers continue ticking instead of freezing.
- **Anti-Idle Pulse**  
  Dispatches a lightweight `pointermove` and `mousemove` pulse every 20 seconds to prevent inactivity and away timeouts.
- **Tab-Discard Protection**  
  Automatically sets `autoDiscardable: false` on the active tab so Chrome does not freeze or discard it from memory.
- **OS Power Keep-Awake**  
  Uses `chrome.power.requestKeepAwake('system')` while an active site is locked so the system does not enter sleep mode.
- **Single-Window Lock**  
  Strictly locks **1 tab/window at a time**. Switching to other tabs or windows never deactivates the locked tab until you explicitly toggle it off or clear it.
- **Stealth Mode**  
  No toolbar badge, no injected page DOM elements, and no console output.

---

## Working Flow

```mermaid
flowchart TD
    A["User opens Popup on target tab"] --> B["Click 'Keep This Window Active' or 'Set' site"]
    B --> C["popup.js saves activeHost & activeTabId in chrome.storage.local"]
    C --> D["background.js enforces Single-Window Lock"]
    D --> E["Sets autoDiscardable: false & chrome.power('system')"]
    D --> F["Sends STATE_UPDATE to content-bridge.js"]
    F --> G["Dispatches __ka_state_sync__ event to content-main.js (MAIN world)"]
    G --> H["Overrides hidden, visibilityState, hasFocus & rAF fallback"]
    G --> I["Blocks visibilitychange, freeze, blur, focusout & mouseleave"]
    G --> J["Starts 20s pointermove + mousemove anti-idle pulse"]
    H --> K["Tab stays Active even when switching tabs or OS windows"]
```

1. **Activate & Lock**: Enabling **Keep This Window Active** saves `activeHost` and `activeTabId` in `chrome.storage.local`, locking only that single tab/window.
2. **Background Enforcement**: `background.js` prevents Chrome from discarding the tab (`autoDiscardable: false`), keeps the OS awake (`chrome.power`), and notifies the tab's content script.
3. **Page-Level Protection**: `content-main.js` (running at `document_start` in `MAIN` world) overrides visibility/focus APIs, blocks leave/blur/freeze events, runs a background `requestAnimationFrame` fallback, and sends a periodic anti-idle pulse until you explicitly turn it off.

---

## Installation (Chrome / Edge)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `Keep Awake` project folder.
4. Keep the extension unpinned in the Extensions menu (puzzle icon) to keep your toolbar clean.

---

## Usage

1. Open the website tab you want to keep active.
2. Open **Keep Awake** from the Extensions menu.
3. Turn **Keep This Window Active** ON (or enter a domain in **Active Site** and click **Set**).
4. Refresh the tab once if it was already open before enabling.
5. While active, other tabs cannot override it. To switch to a different tab/site, turn the toggle **OFF** or click `×` next to the active site first.

---

## Project Structure

```text
Keep Awake/
├── manifest.json       # Manifest V3 configuration & permissions
├── content-main.js     # MAIN-world overrides, event blocking, rAF fallback & anti-idle
├── content-bridge.js   # ISOLATED-world message bridge syncing active state
├── background.js       # Service worker for tab lock, autoDiscardable & chrome.power
├── popup.html          # Minimal dark-themed extension popup
├── popup.css           # Popup styling
├── popup.js            # Popup state & single-window lock logic
└── icons/              # Extension icons (16px, 48px, 128px)
```

---

## Permissions

- `storage` — Stores the active site hostname and locked tab ID locally.
- `power` — Keeps the system awake while a site is locked active.
- `activeTab` & `tabs` — Reads the current tab hostname, enforces single-tab lock, and sets `autoDiscardable: false`.
