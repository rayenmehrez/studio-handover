---
name: edit-reel
description: Edits a creator's talking video into a finished vertical Reel in a chosen style - pauses and failed takes cut, captions timed to the voice, a title, numbered points, an end card - in English, French or Arabic. Use when the user pastes the message copied from the Second Brain Video studio, names one of its styles (Two Tone, Rose Script, Paper Doll, Paper Lab), or asks to edit, cut, caption or restyle a Reel, TikTok or Short, or to change an edit made earlier.
---

# Edit a Reel

The person gives one talking video and gets back one finished vertical video they are proud to post. They are a creator, not a technical person. They already chose everything on the Video studio page, so you do the rest alone and show the result.

Speak their language (the last line of the message says which), in short simple sentences. Never show them commands, word ids or inner file names.

The editing kit is in `scripts/`, beside this file. Every command below is `node "<folder of this file>/scripts/reel.mjs" ...`, written here as `reel ...`. It only reads the original video and never changes it.

## 1. Get ready (first time on a computer)

Run `reel doctor`. If all lines say ok, say nothing about it and go on.

If something is missing, or `node` itself is not found, follow `shared/setup.md`. Installing takes one question with everything in it, then one yes.

## 2. Start from the message

Save the pasted message exactly as it is in a text file in a temporary folder, then run `reel start --request <that file>` from the folder that is open. The kit reads the style, colours, captions, pace, length, ending, language and video from it. It finds the video in the open folder, downloads a link, or opens a window where they choose the file. Before a window opens, say so in one line.

It listens to the video, cuts pauses and failed takes, writes the edit, and prints every word with its id. The first line it prints is the folder of the edit, in Movies (Mac) or Videos, under Reel Studio.

The choices in the message are final. Do not ask about them again. Ask only when:
- the video is missing, will not open, or is longer than 2 minutes (then ask which part to use)
- `Logo: yes` and there is no logo file yet: ask for it once, and go on without it if they have none here
- a name or a word cannot be understood from the sound and it matters

No message, only a video and a wish? Look at `styles/preview.jpg` in the scripts folder, suggest the style that fits, and run `reel start <video or link> --style <name> --lang <en|fr|ar>`.

Use only a video that is theirs or that they may use. For a link to a post (Instagram, TikTok, YouTube), ask for the original file: it is sharper and it is theirs.

## 3. Make the edit

Read `styles/<style>.md` first. It says what makes that style work and what to avoid. For Arabic or French, read `shared/languages.md` too. Then work in the folder the kit made:

**`transcript.json`**: read all of it and correct misheard words in `text`. Never change `id`, `start` or `end`, and never add or remove entries. An empty `text` hides a word.

**`edit.json`**:
- `segments`: `keep: false` cuts a part. The kit already cut pauses and repeated takes. Check its choices: the last complete take is usually the good one. Cut slow hellos, false starts and asides. If the message asks for 60 or 30 seconds, keep the strongest parts up to that length. Never cut in a way that changes what they mean.
- `title`: `{"text": "First line\n*second line*", "until": "w8"}`. Two short lines from their own first sentence, saying what the viewer gets or asks. It leaves with word `until`.
- `keywords`: ids of the words that carry the meaning, one in a sentence at most, and none in a sentence that has no strong word.
- `cards`: each appears from word `from` to word `to`. See the table.
- `focus`: `{"x": 0.5, "y": 0.5, "face": 0.46}`. `x`, `y`: the part of a wide video to keep. `face`: how far down the picture the eyes are, from 0 to 1. Look at a frame and set it, so zooms and cards stay on the face.
- `end`: already filled from the message. The kit adds the last card by itself.

| Card | Use it for |
|---|---|
| `{"kind":"point","n":1,"text":"Start with the *result*","from":"w34","to":"w37"}` | a step or a reason they count, in 2 to 5 words. Leave out `n` for a single point |
| `{"kind":"tags","text":"It does *all this*","from":"w0","to":"w9","items":[{"at":"w3","text":"Covers"}]}` | things they list one after another. Each tag comes with its word |
| `{"kind":"stat","value":30,"before":"","after":" days","text":"without a break","from":"w5"}` | a number they say, never another one. One or two words of text |
| `{"kind":"alert","from":"w1","to":"w9","items":[{"at":"w2","text":"New message"}]}` | messages or notifications they talk about, in their words |
| `{"kind":"thing","thing":"stopwatch","label":"3 seconds","from":"w22","to":"w26"}` | an object that acts out the sentence. Several, each on its word: `"things":[{"thing":"camera","at":"w17"},{"thing":"film","at":"w21"}]` |
| `{"kind":"grid","count":30,"text":"every day","from":"w3","to":"w8"}` | an amount they say, one mark at a time. Up to 31 is a calendar. `"on":3` lights only the first 3, `"shape":"dot"` or `"phone"` changes the marks |
| `{"kind":"cross","items":[{"at":"w17","text":"your camera"},{"at":"w20","text":"your content"}],"from":"w16","to":"w21"}` | things that are **not** the answer: each is struck out. With `"keep":true` the last one stays |
| `{"kind":"versus","left":{"text":"more videos","thing":"film"},"right":{"text":"better start","thing":"rocket","at":"w31"},"from":"w27","to":"w32"}` | a before and an after, a wrong way and a right way |
| `{"kind":"typing","text":"why does nobody watch?","from":"w42","to":"w48"}` | a question people search or ask |
| `{"kind":"phone","text":"3 *hooks*","from":"w27","to":"w32"}` | anything about posting or being watched: their own video plays inside a phone |
| `{"kind":"split","count":4,"from":"w38","to":"w41"}` | a short beat, 1 to 2 seconds: the person in 2, 3, 4 or 6 pictures. Once in a video at most |
| `{"kind":"photo","file":"photo.jpg","text":"","from":"w8","to":"w12"}` | their own photo or screenshot, copied into the folder. Only if they gave one |

`reel things` prints the names of the 112 objects. Any `point`, `stat` or `alert` can carry one too: `"thing":"trophy"`. Take the plain, literal object for the word they say.

Stars mark the word that stands out. What to build from the kind of video in the message:
- **steps**: a `point` for each step, on the words that say it.
- **story**: few cards. A title that opens the question, then let the face carry it.
- **offer**: `tags` for what people get, a `stat` only for a number they say.
- **view**: open on their strongest sentence, a title that takes a side, few cards.

**What makes it strong:** show the sentence, do not write it again. Go through the video sentence by sentence and ask "which object, amount or comparison is this?". In a video of 20 seconds, 5 to 7 cards of at least 4 different kinds feels alive; the same kind three times in a row feels like a slide show. Let the face alone carry the most personal sentence. Never two cards at once.

**More in `edit.json`:** `"dusk":[{"from":"w7","to":"w21"}]` turns the light to evening while they talk about the problem, and it comes back with the answer. `"sound":"off"` takes away the small sounds. `"light":false` leaves dull footage as it is. `"cutout":false` never cuts the person out.

**`brand.json`**: filled from the message. `logo` is the name of a file in the folder.

## 4. Look, fix, then make

1. `reel make <folder> --look` writes still pictures: some from all over the video, and one of every card. Open them and check against `shared/check.md`. Fix what looks worst and look again. This is quick, so do it until it is right.
2. `reel make <folder>` makes the finished video, a few minutes. The first time it also cuts the person out of the picture, which is the slow part and is kept for the next versions. Say so in one line before you start. It prints checks. Fix every line marked FAIL, or tell the person about it. `--` means it could not be checked.
3. Open `frames.jpg` and look once more.

## 5. Show it

Open the finished video for them. Then, in a few lines: where the file is, its length before and after, what you cut, and anything still weak. Say that you cannot hear it and that small quiet sounds were added on the cards, so they should listen once before posting. Ask what they want to change.

They never have to post through you. Do not post or send the video anywhere.

## 6. Changes

Find the smallest change that does it, keep everything else, look, and make again. Earlier versions stay: copy the finished video to `reel-v1.mp4` before you make a new one.

| They say | Change |
|---|---|
| "Bring that sentence back" | `keep` of that part |
| "That word is wrong" | `text` in `transcript.json` |
| "Bigger words" | `"captions": "big"` in `edit.json`, or `"bigger"` when it is `big` already |
| "Another colour" | `look` in `edit.json` (the names are in the style file), or `brand.json` |
| "Slower" or "faster" | `"pace": "calm"` or `"fast"` in `edit.json` |
| "No sounds" | `"sound": "off"` in `edit.json` |
| "Another style" | `reel make <folder> --style <name>` |
| "Another ending" | `end` in `edit.json`: `{"kind":"save"}`, `follow`, `opinion`, `none`, or `{"kind":"comment","word":"GUIDE"}` |

## Always

- Words on the screen are what the person said or gave you. Never invent a number, a result, a quote, a review or a message.
- Never cover the eyes or the mouth.
- The kit adds small sounds on the cards, and no music. If they ask, tell them to add a sound inside Instagram or TikTok when they post: that way they may use it.
- Ask before you install, pay, upload, send or delete anything.
