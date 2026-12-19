# Product Requirements Document: Hacker News Reader

## Overview

Desktop Hacker News client built with Electron. Renders HN stories in a dark glass UI with inline article reading (via Mozilla Readability) and AI-powered hover summaries (GLM-4.5-air via Z.AI). Lives in system tray for persistent background access.

## Problem Statement

Hacker News web UI is noisy, requires a browser tab, and forces context-switching to read linked articles. This app provides a focused, always-available HN interface with built-in reader mode and AI summaries, eliminating the need to leave the app.

## Target Users

Developers and tech professionals who consume HN regularly and want a dedicated, keyboard-friendly, distraction-free reader.

## Core Features

### 1. Story Feed Browser
- 6 feeds: Top, New, Best, Ask HN, Show HN, Jobs
- 30 stories per feed fetched from HN Firebase API
- Displays: title, domain, score, author, time ago, comment count
- Visual score bar showing relative popularity
- Click story to open inline reader

### 2. Inline Article Reader
- Fetches linked article HTML via Node.js (main process)
- Extracts clean article content using Mozilla Readability + jsdom
- Renders with images, headings, code blocks, blockquotes
- External links open in default browser
- "Open in browser" and "HN thread" links in header
- Escape key or Back button returns to feed

### 3. AI Hover Summaries
- 400ms hover delay triggers summary generation
- Fetches article text, sends to GLM-4.5-air (Z.AI coding API)
- 3-sentence summary displayed in floating tooltip
- Cached per story ID (no re-fetch on subsequent hovers)
- Requires `ZAI_API_KEY` environment variable

### 4. System Tray Integration
- Minimize/close hides to system tray (AppIndicator on Linux)
- Tray click toggles window visibility
- Right-click menu: Show / Quit
- App persists in background until explicit quit

### 5. UI Design
- Frameless transparent window (Neo-Noir Glass Monitor aesthetic)
- Dark background with orange (HN) + indigo accent colors
- Monospace font stack (SF Mono, Fira Code, Cascadia Code)
- Custom traffic light dots (close/minimize/maximize)
- Smooth animations (fade-in reader, tooltip transitions)
- Custom scrollbar styling

## Technical Architecture

### Stack
| Layer | Technology |
|-------|-----------|
| Framework | Electron 35 |
| Renderer | Vanilla HTML/CSS/JS (single file) |
| Main Process | Node.js |
| Article Extraction | @mozilla/readability + jsdom |
| AI Summaries | Z.AI GLM-4.5-air (OpenAI-compatible API) |
| Data Source | Hacker News Firebase API (public, no auth) |
| Build | electron-builder (Linux .deb target) |

### IPC Architecture
| Channel | Direction | Purpose |
|---------|-----------|---------|
| `fetch-article` | renderer → main | Article HTML fetch + Readability parse |
| `call-glm` | renderer → main | AI summary generation |
| `minimize-to-tray` | renderer → main | Hide window to tray |

### Why IPC?
jsdom requires SharedArrayBuffer which Electron's renderer disables. All Node-heavy operations (HTTP fetching, DOM parsing, API calls) run in main process.

## File Structure

```
hacker-news/
  main.js          — Electron main process (window, tray, IPC handlers)
  index.html       — Full renderer (HTML + CSS + JS in single file)
  tray-icon.png    — 22x22 orange "Y" icon for system tray
  package.json     — Deps + electron-builder config
  dist/            — Built .deb output
```

## Environment Requirements

- `ZAI_API_KEY` — Required for AI summaries (graceful degradation: summaries fail, app still works)
- Linux with AppIndicator support for tray (Ubuntu 24.04 verified)
- `enable-transparent-visuals` Electron flag for transparent window on Linux/X11

## Non-Goals

- No user accounts or persistence (no login, no saved articles)
- No comment viewing within the app (opens HN thread in browser)
- No offline mode
- No Windows/macOS platform testing (Linux-focused)
- No notification system for new stories

## Future Considerations

- Keyboard navigation (j/k for stories, Enter to read)
- Configurable story count
- Comment thread rendering
- Multiple AI provider fallback
- Auto-refresh on interval
