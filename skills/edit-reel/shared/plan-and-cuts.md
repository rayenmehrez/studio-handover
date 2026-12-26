# Plan and cuts

The scripts already find the words, cut silences and failed takes, fade the sound, reframe and time the captions. Use this file to judge their choices. The commands below are only for extra clips the scripts do not handle.

## Understand first
1. `ffprobe` the video: length, size, rotation, frames per second, sound. Phone videos are often rotated or have a changing frame rate, so convert to a steady 30 fps working copy first.
2. Get the words with a start and end time for each word, exactly as spoken, with "um" and repeats kept. The scripts save them in `transcript.json`.
3. Look at one frame every 2 seconds. Note where the face is, what is behind it, how bright it is, and empty space for text.

## Plan in plain words
Tell them, in five lines or fewer:
- the opening: the strongest 1 to 3 seconds. Prefer their own best sentence over a slow hello
- what goes out: silences, false starts, repeats
- the title and the points you will show
- the end card
- the final length you expect

Of several takes of a sentence, keep the last complete one unless an earlier one is clearly better. Never cut in a way that changes what the person meant.

## Cut
- Cut only between words. Leave 0.03 to 0.2 s of air around the words you keep: less for fast styles, more for calm ones.
- Take out a silence when it is longer than about 0.4 s in fast styles and 0.8 s in calm ones. Keep a breath before an important line.
- Cut each kept part on its own, with the color look of the style, and fade the sound 0.03 s in and out so no cut clicks:

```
ffmpeg -ss START -to END -i work.mp4 -vf "LOOK,fps=30,format=yuv420p" -af "afade=t=in:st=0:d=0.03,afade=t=out:st=LENGTH_MINUS_0.03:d=0.03" -c:v libx264 -crf 16 -c:a aac -ar 48000 part_01.mp4
```

- All parts must have the same size, frame rate and sound rate. Then join them without encoding again: `ffmpeg -f concat -safe 0 -i list.txt -c copy joined.mp4`.
- Hide a jump between two parts of the same shot by changing the framing: 100% then 108 to 115%, always centered on the face.
- Zoom in at most to where the picture stays sharp: 1.5 times for a 1080 video, 2 times for 4K.

## Move every time to the new video
After cutting, a word starts at: `word start - part start + where the part begins in the new video`. Use this for captions, titles and effects. Never time anything on the old video.

## Put pictures and effects on top
- An overlay that starts at second T needs `setpts=PTS-STARTPTS+T/TB`, or it plays from its middle.
- Order, from bottom to top: video, color look, pictures and cards, titles, end card, **captions last**.
- Motion must be the same on every render: drive it from the time in the video, never from a clock or from chance.
