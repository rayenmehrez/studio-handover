# Arabic and French

## Arabic and Tunisian
- Right to left: lines, order of the words that light up, lists, numbers beside a title, arrows and slides. Mirror the layout of the style, not the photos.
- **Font:** Thmanyah, unless the user has a brand font with Arabic letters. "Thmanyah Serif Display" for titles, "Thmanyah Sans" for captions and all other text. Latin words in an Arabic video use Thmanyah's own Latin letters, so a mixed line looks like one font. English and French videos keep the fonts of the style. `shared/setup.md` says how `REEL font` installs it. Without it, go on with the backup font in the style file and say so. Never download it from another site, and never copy its files into a kit, a zip, a repository or a web page: its license forbids sharing them.
- Letters must stay joined. Never split a word into letters, never add space between letters, never stretch with a narrow scale under 85%. To show a word appearing, uncover it with a moving mask from right to left.
- Use the digits 0 to 9. Write English and French words, tool names and brand names in Latin letters, the way they are spelled: correct "كلود كود" to "Claude Code" in `transcript.json`, one word for each entry. The kit keeps Latin words that follow each other in left to right order.
- Write Tunisian as it is spoken. Do not turn it into formal Arabic. Speech tools often mishear dialect, so read every line against the sound and show the user the words you are unsure of before the final render.
- Arabic letters are taller. Give lines 1.4 to 1.6 of space and boxes more room at the bottom.
- There are no capital letters: where a style uses capitals or italics, use a heavier weight or the key color of the style.

## French
- Keep accents, also on capitals. A space goes before : ; ? and !, and it must not break the line.
- French runs longer than English. Make the text smaller before you make it three lines.

Always check one frame in the real language before the full render: joined letters, right order, nothing cut at the edges.
