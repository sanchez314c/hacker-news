# Contributing

1. Fork the repo
2. Create a feature branch (`git checkout -b feature/thing`)
3. Make changes
4. Test locally with `npm start`
5. Commit with a clear message
6. Push and open a PR

## Development

```bash
npm install
npm start
```

The app is two files: `main.js` (Electron main process) and `index.html` (full renderer). No build step needed for development.

## Code Style

- No framework, vanilla JS
- Single-file renderer (HTML + CSS + JS)
- IPC for anything requiring Node.js APIs (HTTP, jsdom)
