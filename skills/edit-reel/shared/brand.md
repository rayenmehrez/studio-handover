# The user's brand

- Three colors: the first replaces the accent of the style, the second its dark or its paper, the third is for small details. Keep text readable: if two colors are too close, darken or lighten one and say so.
- The style must stay recognizable. Change color, font, logo and name. Do not change its layout, motion or rhythm.
- Brand font for titles and key words. If it has no Arabic letters, use Thmanyah for Arabic (`shared/languages.md`).
- Logo: small, on the end card, or in a top corner if they ask. Never stretch it, recolor it or place it on the face.
- The name at the end is copied exactly, with the @.
- Their choices go in `brand.json` in the edit folder. For the next video, copy that file. Never save a password or a key.

## brand.json
`{"colors": {"accent": "#E4683F", "ink": "#1D1C19", "paper": "#F6EFDF"}, "handle": "@name", "logo": "logo.png", "fonts": {"title": "MyFont.ttf", "text": "MyFont.ttf"}}`

Leave out what they did not give. `logo` and font files are copied into the edit folder first. `accent` is the highlight, `ink` the dark, `paper` the light. The text on `accent` is chosen for them, or set it with `onaccent`.
