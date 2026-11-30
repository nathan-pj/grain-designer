# Install and support Grain for a nontechnical designer

The person sharing this repository wants a working local app, not a coding tutorial. Carry out setup yourself when tools permit. Speak simply. Do not ask them to edit source, create environment files or use a terminal when you can do it.

## First installation

1. Check your environment. You need shell/filesystem access on the user's computer, not a disposable remote sandbox. If you only have web chat or a remote container, explain that they must open this repository in Claude Code (or a local Claude Code workspace); do not claim a remote localhost app is installed on their machine.
2. Clone this repository into a fresh user-writable folder, such as `~/Applications/grain-designer` on macOS/Linux or `%USERPROFILE%/grain-designer` on Windows. Do not overwrite an existing app or library.
3. Read package.json. Use Node **24 LTS**. Check `node --version`. If missing/wrong, install Node 24 with an available user-level version manager or guide the user to the official Node 24 installer. Don't substitute Node 18/20: this app uses built-in SQLite. Never replace the user's system runtime silently.
4. Run `npm run setup` in the clone. Resolve build failures before proceeding. Run `npm test`.
5. Run `npm start` in a persistent local terminal. It opens http://127.0.0.1:4320. If occupied, verify whether this is already Grain; reuse it rather than killing unknown processes. If another app owns that port, use `PORT` and make the shortcut consistent.
6. Make a convenient **Open Grain** shortcut that changes to the clone directory and runs npm start with the installed Node 24 on PATH. On macOS a double-clickable `.command` file on Desktop is sufficient; Windows a `.cmd`; Linux a terminal launcher. Quote paths correctly. Reuse an existing Grain server when present. Do not install a login/background service.
7. Verify GET /api/settings and /api/state, and open the UI. Confirm the welcome screen appears on a clean install. Do not copy personal keys/data from any other app.
8. Tell the user: “Grain is open. Paste your Sume API key in the welcome screen, then click Connect & start. Use Open Grain to return next time.” Let them enter credentials in the UI. fal is optional for SeedVR2 only.

## Boundaries

- Never generate a paid test image unless explicitly asked. Saved-key checks do not generate an image.
- Never put credentials in git, logs, screenshots, issues or a README. No keys are shipped.
- Never delete `~/.grain-designer`, images or projects when updating/reinstalling.
- Never touch an existing original Grain app. This edition uses port 4320 and its own storage.
- No ecommerce conventions, campaign parsing, advertiser names or preset projects. Projects are named freely by the designer.
- Keep localhost binding, Host/Origin checks and mutation request header protections.
- Preserve SQLite in-memory temp storage, ordering index and revision polling. Do not restore full-library polling every two seconds.

## Maintenance

Work in this repository. UI: src. Backend: server. Start: scripts/start.mjs. Build with npm run build; test with npm test. Stop/restart the local server after backend edits. Avoid repeated external submissions; remote Sume job IDs are persisted so interrupted retrieval can resume. Keep startup instructions and this guide updated with any installation changes.

## Honest verification

Report what you actually tested. An offline test or model-list response is not proof a paid generation succeeded. macOS is the verified platform; validate Windows/Linux installation on that platform before claiming it works there.
