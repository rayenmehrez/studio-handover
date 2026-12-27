# Studio Handover

The editing half of the Second Brain Video studio. The creator picks a style on the page, taps a few choices and copies one message. Claude reads that message with this plugin and gives back a finished vertical Reel, in English, French or Arabic.

| Style | Feels like |
|---|---|
| [Two Tone](skills/edit-reel/styles/two-tone.md) | a friend with news |
| [Rose Script](skills/edit-reel/styles/rose-script.md) | a pretty, fast diary that also sells |
| [Paper Doll](skills/edit-reel/styles/paper-doll.md) | a funny pop-up book with you in it |
| [Paper Lab](skills/edit-reel/styles/paper-lab.md) | a good teacher with a paper desk |

Also inside: `3d-taste`, art direction for 3D scenes. It stays quiet unless someone asks for 3D.

## Use

1. In the Claude desktop app: **Customize > Plugins > Add > Add marketplace**, paste `rayenmehrez/studio-handover`, turn on **studio-handover**.
2. **Code > Local**, choose the folder with the video.
3. Paste the message from the Video studio page and send it.

The first time, Claude asks once to install free tools (about 900 MB). It needs a computer: Mac with macOS, or Windows 10 or newer. A phone or a cloud session cannot do it.

## What is where

- `skills/edit-reel/SKILL.md`: how Claude works, step by step
- `skills/edit-reel/styles/`: one file for each style
- `skills/edit-reel/shared/`: setup, checks, Arabic and French
- `skills/edit-reel/scripts/`: the editing kit. `reel.mjs` cuts, cuts the person out, times the captions, draws and checks the video. Everything runs on the person's computer and nothing is uploaded

The words the page writes and the words the kit reads are in one place: `scripts/lib/request.mjs`. Change both together.

## License

Not open source. The repository is public so that people can install the plugin. See [licenses/CREDITS.md](licenses/CREDITS.md) for the parts by others.
