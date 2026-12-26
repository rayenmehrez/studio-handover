# Studio Handover

Video editing styles for the Lumina Video studio. Claude takes one talking video and gives back a finished vertical Reel, in English, French or Arabic.

## Styles

| Style | Feels like |
|---|---|
| [Clean Talk](skills/edit-reel/styles/clean-talk.md) | a clear, friendly expert |
| [Soft Luxury](skills/edit-reel/styles/soft-luxury.md) | a quiet, expensive magazine |
| [Bold Pop](skills/edit-reel/styles/bold-pop.md) | a loud, funny friend |
| [Magazine](skills/edit-reel/styles/magazine.md) | cut paper on a table |
| [Cinema](skills/edit-reel/styles/cinema.md) | a short film |
| [Rose Script](skills/edit-reel/styles/rose-script.md) | a pretty, fast diary that also sells |
| [Paper Doll](skills/edit-reel/styles/paper-doll.md) | a funny pop-up book with you as a sticker on the page |
| [Paper Lab](skills/edit-reel/styles/paper-lab.md) | a bright desk where the idea is built out of paper |
| [Two Tone](skills/edit-reel/styles/two-tone.md) | a sharp friend telling you the news |

Each style is one file. The parts they share (cuts, captions, Arabic and French, brand, checks) are in `skills/edit-reel/shared/`.

Also inside: `3d-taste`, art direction for 3D scenes. It stays quiet unless the user asks for 3D.

## Install

You need a computer, the Claude desktop app and a paid Claude plan.

1. In the Claude app, open **Customize > Plugins > Add > Add marketplace**.
2. Paste `rayenmehrez/studio-handover` and add it.
3. Turn on **studio-handover**.

In Claude Code, one line does the same:

```
/plugin install studio-handover --marketplace rayenmehrez/studio-handover
```

Then open **Code > Local**, choose the folder with your video, and type `/edit-reel`. The first time, Claude asks once before it installs the video tools.

Arabic videos use the free font [Thmanyah](https://font.thmanyah.com). Claude opens its page, you press download, and the font is installed by itself.

## Status

- The video file stays on your computer. Claude reads its words and looks at some still pictures from it.
- Tested on a Mac with drawn sample videos in English, French and Arabic. Not yet tested on Windows or with many real videos.
- The scripts draw the core of each style, not yet every piece described in its file.
- Tests: `npm ci && npm test` in `skills/edit-reel/scripts/`.

## Credits

See [licenses/CREDITS.md](licenses/CREDITS.md).
