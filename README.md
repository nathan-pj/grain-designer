# Grain — designer edition

A quiet, local image studio. Generate with Sume, keep references and prompts together, organise projects your way, and optionally upscale with SeedVR2 through fal.

## Start here — no coding required

1. Install **Claude Code**, or open Claude Desktop's **Code** workspace with access to a local folder. Ordinary Claude chat cannot install apps on your computer.
2. Paste this repository's GitHub URL into Claude with this message:

   > Install this Grain designer edition for me. Read CLAUDE.md and follow it. I'm not technical. Set it up, launch it, and make me a shortcut to open it again. Don't generate any paid images. When it opens, show me where to paste my Sume API key.

3. Claude opens Grain in your browser. In the welcome screen, paste your **full Sume API key** and click **Connect & start**. Find the key in your Sume workspace under **Settings → API keys**. You need your own Sume account and balance.
4. Describe an image and click **Generate**. Reference images are optional: drag, paste or upload them.

You don't need an OpenAI key, a ChatGPT subscription, Higgsfield, or any naming conventions.

## Everyday use

- **Create:** write a prompt, select a model and options, then Generate. Enter generates; Shift+Enter starts a new line.
- **References:** drag thumbnails to change their order.
- **Projects:** name and group them however you like.
- **Inspect:** click an image, then use the arrow buttons or ← / → keys to browse.
- **Recreate:** brings the prompt and references back for another version.
- **Upscale:** send an image from its menu or paste an image into Upscaler. A separate fal key is required; paste it into Settings → Optional: image upscaling. Resize the input before running SeedVR2. fal charges separately.
- **Settings:** always available near the top-right to replace keys or read the quick guide.
- **Reopen:** use the shortcut Claude creates, or ask Claude “Open my Grain designer app”.
- **Stop:** close the launch terminal, or press Ctrl+C there. Closing the browser alone doesn't stop pending jobs.

## What stays on your computer

Your library, prompts and credentials live in `~/.grain-designer/`. Keep that folder if you move or reinstall. API keys are stored in local files, never included in the repository or sent back to the browser. Generating sends your prompt and selected references to Sume. Upscaling sends the selected image to fal. Neither paid service is included with the app.

This is a separate copy of Grain. It uses port **4320**, separate storage and an empty initial library. It does not import another person's keys or images.

## Troubleshooting

- **Page won't open:** use your shortcut again. Address: http://127.0.0.1:4320.
- **Connection error:** Settings → paste the full key → Save & check connection. Check your provider's balance and status.
- **Image still generating:** keep Grain running. Known Sume jobs are retrieved again after temporary connection failures; don't repeatedly submit the same prompt.
- **Need help:** paste the error into Claude with this repository URL. Never paste a key into a GitHub issue.

## Manual setup (for Claude or a developer)

Requires **Node.js 24 LTS** and npm. macOS, Windows and Linux are intended; the current copy is tested on macOS. No native build or Xcode is needed.

```sh
npm run setup
npm start
```

`npm start` opens the local browser app and keeps its server running. `npm test` runs offline regression tests. After editing code, run `npm run build` and restart the server. Use `GRAIN_NO_OPEN=1` for automated checks. `STUDIO_DATA_DIR` overrides the library directory for tests.

The folder structure is React UI in `src/`, local backend in `server/`, and startup code in `scripts/`. API integrations and model options are inherited from Grain; model availability depends on your Sume account.
