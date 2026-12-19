/**
 * preload.js — contextBridge surface for renderer.
 *
 * FIX [CRITICAL #1]: nodeIntegration is off + contextIsolation is on.
 * The renderer gets ONLY these explicitly whitelisted APIs, nothing from Node.
 * The API key (ZAI_API_KEY) is never exposed here — it stays in main process.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Open a URL in the system browser (main process validates protocol).
  openExternal: (url) => ipcRenderer.send('open-external', url),

  // Minimize app to tray.
  minimizeToTray: () => ipcRenderer.send('minimize-to-tray'),

  // Fetch and parse an article via Readability in main process.
  // Returns { content: string|null, textContent: string|null }.
  fetchArticle: (url) => ipcRenderer.invoke('fetch-article', url),

  // Call GLM summarization in main process (API key stays in main).
  // Returns string summary or throws.
  callGLM: (prompt) => ipcRenderer.invoke('call-glm', prompt)
});
