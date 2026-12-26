# Setup

`REEL` below means `node "<this skill's folder>/scripts/reel.mjs"`. Always quote the path.

1. Is Node there? `node --version` must say 22.19 or newer. If not, the user installs it from https://nodejs.org (the LTS button), then you go on.
2. `REEL doctor` lists every part as `ok` or `MISSING`. All ok: say nothing and start.
3. Something missing: `REEL setup` prints what it would install and installs nothing. Ask **one** question with everything in it: what, why in simple words, the size, and that it happens once.
4. After a yes: `REEL setup --yes`, then `REEL doctor` again.

| Part | What it does | Size |
|---|---|---|
| FFmpeg | cuts the video and the sound | |
| whisper.cpp and its speech model | writes down every word with its time, on this computer | model 488 MB |
| Renderer and free fonts | draws the captions and the titles | about 130 MB |
| Browser for drawing the video | the renderer's own small Chrome, apart from theirs | |

Rules:
- On a Mac, FFmpeg and whisper.cpp come through Homebrew. If it is missing, the user installs it from https://brew.sh, because it asks for their computer password. Never ask for that password.
- On Windows and Linux, whisper.cpp is a manual download: guide them with the link that setup prints, one step at a time.
- Check the free disk space before a download.
- If a download is blocked, say which one. Do not try to go around a company or school block.
- An update of this skill can remove the renderer. Run doctor again, setup puts it back.
- Fonts come with setup, except Thmanyah.

## Thmanyah, the Arabic font
For a video in Arabic, set it up by default, before the first edit. Its license allows downloads only from its own site, so the user presses one button:
1. Say in one sentence that the page of the Arabic font opens and they press download there. It is free.
2. Run `REEL font`. It opens https://font.thmanyah.com, waits, and installs the font from the Downloads folder by itself.
3. It says "Not there yet": wait until they are done and run it again. If they would rather skip it, go on with the backup font.

Never get it from npm, a CDN, GitHub or any other copy. Never copy a commercial font from another program.
