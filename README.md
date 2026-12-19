# Hacker News Reader

Desktop Hacker News client with inline article reading and AI-powered summaries. Built with Electron.

## Features

- **6 Feed Tabs** - Top, New, Best, Ask HN, Show HN, Jobs
- **Inline Reader** - Click any story to read the full article inside the app (extracted via Mozilla Readability)
- **AI Summaries** - Hover over a story for a 3-sentence summary (powered by GLM-4.5-air)
- **System Tray** - Minimizes to tray for quick access, persists in background
- **Dark Glass UI** - Frameless transparent window with Neo-Noir aesthetic

## Quick Start

```bash
npm install
npm start
```

## Requirements

- Node.js 22+
- Linux with X11 (tested on Ubuntu 24.04)
- `ZAI_API_KEY` environment variable (for AI summaries, optional)

## How It Works

Stories are fetched from the [Hacker News Firebase API](https://github.com/HackerNews/API). Clicking a story fetches the linked article, extracts clean content using jsdom + Readability, and renders it inline with images and formatting preserved.

AI summaries are generated on hover via the Z.AI GLM-4.5-air model. Summaries are cached per story so repeated hovers are instant.

## Build

```bash
npm run build:linux
```

Produces a .deb package in `dist/`.

## Controls

| Action | Effect |
|--------|--------|
| Click story | Open in reader |
| Hover story (400ms) | Show AI summary |
| Escape / Back button | Close reader |
| Click "comments" | Open HN thread in browser |
| Red dot / window close | Hide to tray |
| Yellow dot | Hide to tray |
| Tray click | Toggle window |
| Tray right-click > Quit | Exit app |

## Tech Stack

- Electron 35
- @mozilla/readability + jsdom
- Z.AI GLM-4.5-air (OpenAI-compatible API)
- Hacker News Firebase API

## License

MIT
