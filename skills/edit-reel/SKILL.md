---
name: edit-reel
description: Edit a talking video into a finished vertical Reel in a chosen Lumina style - clean cuts, captions timed to the voice, titles, numbered points, end card - in English, French or Arabic. Use when the user types /edit-reel, pastes the message copied from the Lumina Video studio, names a Lumina style (Clean Talk, Soft Luxury, Bold Pop, Magazine, Cinema, Rose Script, Paper Doll, Paper Lab, Two Tone), asks to edit, cut, caption or style a Reel, TikTok or Short, or asks to change an edit made earlier.
---

# Edit a Reel in a Lumina style

Goal: the user gives one talking video and gets back one finished vertical video they are proud to post. They are a creator, not a technical person. Do the technical work yourself, explain each step in one simple sentence, in their language, and never show them commands, word ids or file names from inside the edit folder.

Works with any Claude model. Where a step says "look", open the picture and look at it. If you cannot view pictures, say so in the final summary.

`REEL` means `node "<this skill's folder>/scripts/reel.mjs"`.

## 1. Read the request

The Lumina message has these lines. Use what is there and ask only for what is missing and needed.

| Line | Meaning |
|---|---|
| `Style:` | the id of a style in the table below |
| `Brand colors:` | hex colors, or "use the colors of the style" |
| `Font:` | the brand font, or the font of the style. If they do not have the font file, use the style's and say so |
| `Logo:` | if yes, ask for the file once. Never draw or invent a logo |
| `Name at the end:` | shown on the end card, exactly as written |
| `Language:` | language of the captions and of your messages |
| `About:` | the topic, helps you spell names and choose key words |
| `Video:` | a link, or a file they choose on their computer |

- A link must be one the user owns and can download (Drive, Dropbox, a direct file) and open to anyone who has it. For an Instagram, TikTok or YouTube link, ask for the original file: it is sharper and it is theirs.
- No video given: look for one in the open folder. If there is none, say a window is opening and run `REEL pick video`. Nothing is uploaded.
- No style named: read the table, suggest one in a sentence, and show `scripts/styles/preview.jpg` if it helps.

## 2. The style

Open only the file of the chosen style.

| Style | File | Best for |
|---|---|---|
| Clean Talk | `styles/clean-talk.md` | tips, tutorials, business |
| Soft Luxury | `styles/soft-luxury.md` | beauty, coaching, calm stories |
| Bold Pop | `styles/bold-pop.md` | energy, humor, strong opinions |
| Magazine | `styles/magazine.md` | stories, news, lists |
| Cinema | `styles/cinema.md` | emotional or documentary stories |
| Rose Script | `styles/rose-script.md` | product demos, lifestyle, before and after |
| Paper Doll | `styles/paper-doll.md` | personal stories, introductions, humor |
| Paper Lab | `styles/paper-lab.md` | explainers, steps, numbers |
| Two Tone | `styles/two-tone.md` | news, tools, strong opinions |

The scripts draw the core of each style: background, colors, fonts, captions, title, zooms and the cards in step 4. The style file describes the full look. Use it to choose the words, the cards and their order, and to judge the result. Never promise a piece the scripts cannot draw. If the user asks for one, say it is not in the kit yet.

## 3. Start

1. **Set up.** Follow `shared/setup.md`. Installing anything needs one yes.
2. `REEL start "<video or link>" --style <id> --lang <en|fr|ar> --out "<folder of the video>/edit/<short name>"`. It listens to the video, cuts silences and failed takes, and prints every word with its id. Always name the language when you know it. For a link, use the open folder.
3. For Arabic or French, read `shared/languages.md`.

## 4. Edit, in the edit folder

**`transcript.json`**: read all of it and correct misheard words in `text`. Never change `id`, `start` or `end`, and never add or remove entries. An empty `text` hides a word. Speech tools mishear Arabic often: compare every line with the topic, and ask the user about words you cannot be sure of.

**`edit.json`**:

- `segments`: `keep` false takes a part out. Check every part the scripts cut: the last complete take is usually the good one. `start` and `end` can be trimmed. `shared/plan-and-cuts.md` says how to choose.
- `title`: `{"text": "First line\n*second line*", "until": "w8"}`. Two short lines, from what the person says.
- `keywords`: word ids to highlight, about one in each sentence.
- `focus`: `{"x": 0.5, "y": 0.5}`, the part of a wide video to keep. 0 is left or top, 1 is right or bottom.
- `cards`: each has `from` and `to` word ids and shows while those words are said.

| Card | For |
|---|---|
| `{"kind": "point", "n": 1, "text": "Start with the *result*", "from": "w20", "to": "w26"}` | a numbered step |
| `{"kind": "tags", "text": "It does *all this*", "items": [{"at": "w3", "text": "Hooks"}], "from": "w0", "to": "w9"}` | a spoken list, each item on its own word |
| `{"kind": "alert", "items": [{"at": "w23", "text": "Part two?"}], "from": "w23", "to": "w30"}` | messages that pop up |
| `{"kind": "stat", "value": 1200, "before": "", "after": "", "text": "views this week", "from": "w39", "to": "w44"}` | a true number the person said |
| `{"kind": "photo", "file": "photo.jpg", "text": "optional", "from": "w10", "to": "w16"}` | their own photo, copied into the edit folder. `REEL pick photo` opens a window |
| `{"kind": "cta", "text": "Save this", "from": "w45"}` | the last line. No `to` |

Asterisks mark the highlighted words in titles and cards. Nothing on screen may be made up.

**`brand.json`**: colors, name, logo and font. `shared/brand.md`.

## 5. Look, make, check

1. `REEL make "<edit folder>" --look` makes still frames. Open `contact-sheet.jpg` in the folder it prints: the face is in the frame and free, no text is cut, highlights sit on the right words. Fix and look again.
2. `REEL make "<edit folder>"` makes the video and checks the file. Fix every line that says FAIL, or tell the user.
3. Go through `shared/check.md` and `shared/captions.md`. The first full video is a draft, not the result.
4. Open the video for them. In three lines: what you cut, the length before and after, what you checked. Say that you cannot hear the sound, and ask what they want to change.

The user does not have to approve a plan first: the original is never touched, so show a finished first version and let them react to it. Ask before the cut only when a part changes the meaning.

## Changes

Change only what they asked and keep everything else. Before you make it again, copy the last video to `reel-<style>-v1.mp4`, then `-v2`, so no version is lost.

| They say | Change |
|---|---|
| "Keep that sentence" | `keep` of that segment |
| "That word is wrong" | `text` in the transcript |
| "Try another style" | `REEL make "<edit folder>" --style <id>` |
| "Use my colors" | `brand.json` |
| "Bigger title", "slower" | copy the style's folder in `scripts/styles/` under a new name, change its `style.css` or `style.json`, use the new name |

## Always

- The original video is never changed, moved or deleted.
- Edit only a video that is theirs or that they may use.
- The voice leads, pictures follow. If a picture idea fights the voice, drop it.
- Never cover the eyes or the mouth, except where the style file allows a short moment.
- Text on screen says what the person said, or what the user gave you. Never invent a number, a result, a quote or a review.
- No music or sound effect unless they ask. The scripts do not add any, so say so.
- If they send a Reel they like, take its pace, layout and mood. Never copy its text, footage, logo or music.
- Ask before you install, pay, upload, post, send or delete anything. The user posts the Reel, not you.

## Done means

The video plays from start to end, 1080 x 1920, captions in time and spelled right, nothing important under the Instagram buttons, the brand and the name on the end card right, the original untouched, and you have looked at frames from every part. Then tell them: where the file is, how long it is, what you checked, and anything still weak.
