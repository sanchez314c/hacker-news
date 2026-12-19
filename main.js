const { app, BrowserWindow, shell, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const https = require('https');
const { JSDOM } = require('jsdom');
const { Readability } = require('@mozilla/readability');

app.setName('hackernews-reader');

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals');
}

let win;
let tray = null;

// FIX [CRITICAL #2]: Only allow safe protocols through shell.openExternal.
// Blocks javascript:, file://, ssh://, data: and any other non-web scheme.
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:']);

function safeOpenExternal(url) {
  try {
    const parsed = new URL(url);
    if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      console.warn(`[security] Blocked openExternal for disallowed protocol: ${parsed.protocol}`);
      return;
    }
    shell.openExternal(url);
  } catch {
    console.warn(`[security] Blocked openExternal for unparseable URL: ${url}`);
  }
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'tray-icon.png'));
  tray = new Tray(icon);
  tray.setToolTip('Hacker News');

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show', click: () => { win.show(); win.focus(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (win.isVisible()) {
      win.hide();
    } else {
      win.show();
      win.focus();
    }
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 900,
    height: 750,
    backgroundColor: '#0a0a0f',
    titleBarStyle: 'hidden',
    titleBarOverlay: false,
    frame: false,
    transparent: true,
    // FIX [CRITICAL #1]: contextIsolation on, nodeIntegration off.
    // All Node access moved to preload. Renderer is now a standard web context.
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.loadFile('index.html');

  // FIX [CRITICAL #2]: Validate URL before openExternal in window-open handler too.
  win.webContents.setWindowOpenHandler(({ url }) => {
    safeOpenExternal(url);
    return { action: 'deny' };
  });

  win.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });

  win.on('minimize', (e) => {
    e.preventDefault();
    win.hide();
  });
}

// FIX [HIGH #5]: Only allow https:// URLs in fetchUrl — reject http:// to prevent MITM.
// FIX [MEDIUM #9]: URL validation happens here before any I/O.
function isAllowedFetchUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function fetchUrl(url, redirects = 0) {
  if (redirects > 5) return Promise.resolve('');
  // FIX [HIGH #5 / MEDIUM #9]: Reject non-https and non-http-parseable URLs.
  if (!isAllowedFetchUrl(url)) return Promise.resolve('');

  return new Promise((resolve) => {
    const req = https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      timeout: 8000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const next = new URL(res.headers.location, url).href;
        res.resume();
        // FIX [LOW #10]: Validate redirect target too — prevents redirect to file:// etc.
        if (!isAllowedFetchUrl(next)) { res.resume(); resolve(''); return; }
        return fetchUrl(next, redirects + 1).then(resolve);
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
        if (body.length > 500000) {
          req.destroy();
          res.destroy();
          resolve(body);
        }
      });
      res.on('end', () => resolve(body));
      res.on('error', () => resolve(''));
    });
    req.on('error', () => resolve(''));
    req.on('timeout', () => { req.destroy(); resolve(''); });
  });
}

ipcMain.on('minimize-to-tray', () => { if (win) win.hide(); });

// FIX [CRITICAL #2 / MEDIUM #9]: Validate URL from renderer before fetching.
ipcMain.handle('fetch-article', async (event, url) => {
  if (!url || !isAllowedFetchUrl(url)) return { content: null, textContent: null };
  try {
    const html = await fetchUrl(url);
    if (!html) return { content: null, textContent: null };
    const dom = new JSDOM(html, { url });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();
    return {
      content: article ? article.content : null,
      textContent: article ? article.textContent : null
    };
  } catch {
    return { content: null, textContent: null };
  }
});

// FIX [CRITICAL #2 / MEDIUM #9]: openExternal IPC — validate URL from renderer.
ipcMain.on('open-external', (event, url) => {
  safeOpenExternal(url);
});

// FIX [LOW #11]: Check for API key before attempting request; return clear error.
ipcMain.handle('call-glm', async (event, prompt) => {
  const key = process.env.ZAI_API_KEY || '';
  if (!key) {
    throw new Error('ZAI_API_KEY not set — AI summaries unavailable.');
  }

  const payload = JSON.stringify({
    model: 'glm-4.5-air',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 200,
    temperature: 0.3
  });

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.z.ai',
      path: '/api/coding/paas/v4/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`,
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 15000
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => body += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (json.error) return reject(new Error(json.error.message));
          resolve(json.choices?.[0]?.message?.content || 'No summary generated.');
        } catch (e) { reject(e); }
      });
    });
    req.on('error', (e) => reject(e));
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.write(payload);
    req.end();
  });
});

app.on('ready', () => {
  createWindow();
  createTray();
});

app.on('before-quit', () => { app.isQuitting = true; });
app.on('window-all-closed', () => {});
