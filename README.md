# 🎯 Focus Tab Guardian

> A Manifest V3 Chrome extension that helps you stay focused by monitoring tab switches and warning you when you drift away from your important tabs.

![Chrome](https://img.shields.io/badge/Chrome-MV3-4285F4?logo=googlechrome&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/License-MIT-green)

---

## ✨ Features

- **Focus Mode Toggle** — Enable/disable focus mode with a single click; state persists across browser restarts
- **Multi-tab Support** — Add multiple domains or URLs (YouTube, ChatGPT, Google Docs, etc.) to your focus list
- **Instant Overlay Warning** — A full-screen Shadow DOM dialog appears the moment you leave a focus tab
- **Distraction Timer** — Configurable countdown (default: 5 min); fires a Chrome notification if you stay away too long
- **Smart Domain Matching** — Matches by domain (e.g., `youtube.com`) OR specific URL prefix (e.g., a playlist URL)
- **Event-driven** — Uses Chrome APIs exclusively; zero polling loops
- **Dark Theme UI** — Clean, modern popup with live feedback

---

## 📸 Screenshots

| Popup UI | Warning Overlay |
|---|---|
| Toggle focus mode, manage your list, set the timer | Full-screen overlay with Return / Continue options |

---

## 🛠️ Installation (Load Unpacked)

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions`
3. Enable **Developer mode** (toggle in the top-right corner)
4. Click **Load unpacked**
5. Select the `focus/` folder (the one containing `manifest.json`)
6. The 🎯 icon will appear in your toolbar

---

## 🚀 How to Use

### Step 1 — Add focus tabs
1. Open YouTube (or ChatGPT, Google Docs, etc.)
2. Click the 🎯 toolbar icon
3. Click **+ Add Current Tab** — the domain is added to your focus list

### Step 2 — Enable Focus Mode
- Flip the **Focus Mode** toggle to ON

### Step 3 — Browse normally
- Navigating *between* focus tabs → no interruption
- Switching to a non-focus tab → instant warning overlay appears

### Step 4 — Respond to the warning
| Action | Result |
|---|---|
| **Return to Focus Tab** | Automatically switches back to your last focus tab |
| **Continue Anyway** | Dismisses the overlay; distraction timer starts |

### Step 5 — Distraction notification
If you stay on a non-focus tab longer than your configured time (default: 5 minutes), Chrome fires a desktop notification reminding you to return.

---

## ⚙️ Configuration

| Setting | Default | Description |
|---|---|---|
| Focus Mode | Off | Master on/off switch |
| Focus List | Empty | Domains / URLs that are considered "safe" |
| Distraction Timer | 5 minutes | Time before the reminder notification fires |

Timer can be changed in the popup under **Distraction Timer** → enter minutes → **Save Timer**.

---

## 📁 File Structure

```
focus/
├── manifest.json      # MV3 manifest — permissions & entry points
├── background.js      # Service worker — all tab monitoring & timer logic
├── content.js         # Injected into pages — renders the warning overlay
├── popup.html         # Extension popup markup
├── popup.js           # Popup interaction logic
├── styles.css         # Popup dark-theme styles
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 🏗️ Architecture

```
┌─────────────┐   onActivated / onFocusChanged / onUpdated   ┌──────────────────────┐
│  Chrome APIs │ ──────────────────────────────────────────► │  background.js (SW)  │
└─────────────┘                                              │                      │
                                                             │  • isTabInFocusList  │
                                                             │  • distractionTimer  │
                                                             │  • sendMessage ──────┼──► content.js overlay
                                                             │  • notifications     │
                                                             └──────────────────────┘
                                                                       ▲
                                                              popup.js │ chrome.storage.local
                                                                       │
                                                             ┌──────────────────────┐
                                                             │   chrome.storage     │
                                                             │  focusEnabled        │
                                                             │  focusList           │
                                                             │  timerDuration       │
                                                             │  lastFocusTabId      │
                                                             └──────────────────────┘
```

---

## 🔒 Permissions Explained

| Permission | Why it's needed |
|---|---|
| `tabs` | Read tab URLs and switch between tabs |
| `storage` | Persist focus list and settings |
| `notifications` | Fire the distraction reminder |
| `activeTab` | Read the current tab when clicking the popup |
| `scripting` | Inject the warning overlay into pages |
| `<all_urls>` | Allow content script to run on any page |

---

## 🧩 Scenarios

**Scenario A — YouTube playlist + Twitter**
1. Add `youtube.com` to focus list, enable Focus Mode
2. Start watching your playlist
3. Open Twitter → warning overlay appears immediately
4. Stay on Twitter for 5+ min → Chrome notification fires

**Scenario B — Multi-tab workflow**
1. Add `chatgpt.com` and `docs.google.com`
2. Switch between ChatGPT and Google Docs freely → no warnings
3. Open Reddit → warning + timer

---

## 🤝 Contributing

Pull requests are welcome. For major changes, open an issue first to discuss what you'd like to change.

1. Fork the repo
2. Create your branch: `git checkout -b feature/my-feature`
3. Commit your changes: `git commit -m 'Add my feature'`
4. Push: `git push origin feature/my-feature`
5. Open a Pull Request

---

## 📄 License

[MIT](LICENSE)
