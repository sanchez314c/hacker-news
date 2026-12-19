# Security & Quality Audit Report

**Date:** 2026-05-03  
**Files audited:** `main.js`, `index.html`  
**Stack:** Electron 41, vanilla JS renderer, Node.js main, jsdom, @mozilla/readability

---

## Findings & Fixes Applied

### [CRITICAL] #1 — nodeIntegration + contextIsolation misconfiguration
**File:** `main.js`  
**Risk:** Renderer had full Node.js access (`nodeIntegration: true`, `contextIsolation: false`). Any XSS in the renderer (e.g. from Readability HTML) would have direct access to `require`, `fs`, `child_process`, and the entire Node API — full system compromise.  
**Fix:** `nodeIntegration: false`, `contextIsolation: true`, `preload: preload.js`. Created `preload.js` exposing only a minimal `window.electronAPI` surface via `contextBridge`. Renderer is now a standard sandboxed web context. All `require('electron')` calls removed from `index.html`.

---

### [CRITICAL] #2 — Unsafe `shell.openExternal` with user-controlled URLs
**Files:** `main.js`, `index.html`  
**Risk:** `shell.openExternal` was called directly with URLs from HN API data and from Readability-extracted article content. A `javascript:`, `file://`, `ssh://`, or `data:` URI in a story URL or article link would execute arbitrary code or expose local files.  
**Fix:** `safeOpenExternal(url)` added to `main.js` — parses URL, allows only `https:` and `http:` protocols, warns and returns on anything else. All `openExternal` calls in renderer route through `ipcMain.on('open-external')` → `safeOpenExternal`. `setWindowOpenHandler` also routes through `safeOpenExternal`. Redirect targets in `fetchUrl` also validated.

---

### [HIGH] #3 — Readability `article.content` injected via `innerHTML` without sanitization
**Files:** `index.html`  
**Risk:** Readability strips `<script>` tags but inline event handlers (`onerror`, `onload`, `onclick`) and `javascript:` href/src values survive. Injecting unsanitized Readability output via `innerHTML` = stored XSS from arbitrary third-party pages.  
**Fix:** `sanitizeReadabilityContent(html)` added — walks all elements post-parse, strips every `on*` attribute, and removes `javascript:`/`data:`/`vbscript:` values from href/src/action/formaction. Also removes `<base>` and `<meta http-equiv>` tags. Applied before every `innerHTML` assignment of article content.  
GLM summary tooltip switched to `textContent` (never `innerHTML`) since API response is plain text.

---

### [HIGH] #4 — URLs baked into inline `onclick` attributes via template literal concatenation
**Files:** `index.html`  
**Risk:** The original code built story list HTML via template literals, embedding `sourceUrl` directly into `onclick="shell.openExternal('${sourceUrl.replace(/'/g, "\\'")}')"`. Single-quote escaping is insufficient in an HTML attribute context and cannot handle all URL edge cases. Also relied on `require('electron')` being available in renderer.  
**Fix:** Story list and reader header rebuilt with `createElement` / `addEventListener`. No URLs are ever serialized into HTML attribute strings. Event listeners close over the URL value directly.

---

### [HIGH] #5 — `fetchUrl` accepted `http://` URLs
**File:** `main.js`  
**Risk:** Plaintext HTTP fetches are MITM-able. An attacker on the local network could serve crafted HTML that survives Readability and exploits the innerHTML injection above.  
**Fix:** `isAllowedFetchUrl()` added — only `https:` passes. `fetchUrl` rejects any non-https URL immediately. Redirect targets also validated. The old `http`/`https` module split removed; only `https` module used now.

---

### [MEDIUM] #6 — Unbounded caches growing forever
**File:** `index.html`  
**Risk:** `storyDataMap`, `summaryCache`, `articleCache` were plain objects with no eviction. A long-running session browsing many feeds would accumulate hundreds of entries indefinitely — memory leak.  
**Fix:** All three replaced with a `makeCache()` LRU-evicting Map (max 100 entries, evicts oldest on overflow).

---

### [MEDIUM] #7 — Race condition: rapid story clicks + async fetch
**File:** `index.html`  
**Risk:** Clicking story A, then quickly clicking story B before A's fetch resolved would result in B's reader content being overwritten by A's resolved fetch, showing the wrong article.  
**Fix:** `readerLoadId` stamp (Symbol per open call). The async completion checks `readerLoadId !== loadId` before writing to DOM and returns silently if another load has started.

---

### [MEDIUM] #8 — `fetchJSON` had no error handling
**File:** `index.html`  
**Risk:** `(await fetch(url)).json()` throws unhandled promise rejection on non-2xx responses or network failure. The HN API occasionally returns 429 or 5xx.  
**Fix:** `fetchJSON` now checks `res.ok` and throws a descriptive `Error` if false. Story item fetches use `.catch(() => null)` so one bad item doesn't abort the whole load.

---

### [MEDIUM] #9 — No URL validation before `fetch-article` IPC
**File:** `main.js`  
**Risk:** Renderer could pass any string as the `url` argument to `ipcMain.handle('fetch-article')`, including `file:///etc/passwd` or other local paths, causing the main process to read and return local file contents.  
**Fix:** `fetch-article` handler validates URL with `isAllowedFetchUrl()` before any I/O. Returns `{content:null, textContent:null}` immediately for invalid/non-https URLs.

---

### [LOW] #10 — Redirect chain body truncation didn't abort properly
**File:** `main.js`  
**Risk:** `res.destroy()` was called when body exceeded 500KB but `req` was not destroyed, and the redirect target URL wasn't validated — a redirect to `file://` would have been followed.  
**Fix:** Both `req.destroy()` and `res.destroy()` called on oversize body (resolves with partial body). Redirect target URL validated with `isAllowedFetchUrl()` before following.

---

### [LOW] #11 — No API key check before GLM request
**File:** `main.js`  
**Risk:** With an empty `ZAI_API_KEY`, the request was sent anyway, consuming one HTTPS round-trip, getting a 401, and propagating an opaque error back to the renderer.  
**Fix:** `call-glm` handler checks for empty key and throws `'ZAI_API_KEY not set — AI summaries unavailable.'` immediately, saving the round-trip and giving a clear diagnostic.

---

## New Files

| File | Purpose |
|------|---------|
| `preload.js` | contextBridge surface — exposes `window.electronAPI` with 4 methods: `openExternal`, `minimizeToTray`, `fetchArticle`, `callGLM`. No Node internals exposed. |

---

## Verification

- `node --check main.js` — PASS  
- `node --check preload.js` — PASS  
- No `require('electron')` remaining in `index.html`  
- No `shell.openExternal` calls outside `safeOpenExternal` in `main.js`  
- All renderer `openExternal` calls route through `api.openExternal` → IPC
