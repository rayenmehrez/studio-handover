// Reads the message the buyer copies from the Video studio page. Every line is optional except Style.
const LANG = { arabic: 'ar', french: 'fr', english: 'en' };
const HEX = /#[0-9a-f]{6}\b/gi;
const one = (v, list, or) => list.find((x) => new RegExp(`\\b${x}\\b`, 'i').test(v ?? '')) ?? or;

export function readRequest(text) {
  const line = {};
  for (const row of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z][A-Za-z ]{1,24}?)\s*:\s*(.+?)\s*$/.exec(row);
    if (m && !(m[1].toLowerCase() in line)) line[m[1].toLowerCase()] = m[2].replace(/^"([^"]*)"/, '$1');
  }
  if (!line.style) throw new Error('This message has no "Style:" line. Copy it again from the Video studio page.');
  const colors = (line['brand colors'] ?? '').match(HEX) ?? [];
  const video = line.video ?? '', link = /https:\/\/\S+?(?=[.,)]?(\s|$))/.exec(video)?.[0] ?? '';
  const [, end = 'none', word = ''] = /^(save|follow|comment|opinion|none)\b[\s:]*(.*)$/i.exec(line.end ?? '') ?? [];
  return {
    style: /[a-z][a-z-]*/.exec(line.style.toLowerCase())[0],
    look: /^[a-z]+$/.exec((line.look ?? '').toLowerCase())?.[0] ?? '',
    colors,
    font: /^use the font of the style/i.test(line.font ?? '') ? '' : (line.font ?? '').replace(/\s*\(.*\)$/, ''),
    logo: /^yes/i.test(line.logo ?? ''),
    handle: line['name at the end'] ?? '',
    language: LANG[one(line.language, Object.keys(LANG))] ?? 'auto',
    captions: one(line.captions, ['big', 'normal'], 'normal'),
    pace: one(line.pace, ['calm', 'normal', 'fast'], 'normal'),
    kind: one(line.kind, ['steps', 'story', 'offer', 'view'], ''),
    length: Number(/\d+/.exec(line.length ?? '')?.[0] ?? 0),
    end: { kind: end.toLowerCase(), word: word.replace(/["“”«»]/g, '').trim() },
    about: line.about ?? '',
    video: link ? { link } : { name: /^(?:choose|let me)/i.test(video) ? '' : video.replace(/\s*\(in the open folder\)$/i, '') },
  };
}

/** What the last card says. *Stars* mark the word that stands out. */
export const ENDINGS = {
  en: { save: '*Save* this', follow: '*Follow* me', opinion: 'What do\n*you* think?', comment: (w) => `Comment *${w}*` },
  fr: { save: '*Enregistre* ça', follow: '*Suis*-moi', opinion: 'Et toi,\ntu en penses *quoi ?*', comment: (w) => `Écris *${w}*\nen commentaire` },
  ar: { save: '*احفظ* الفيديو', follow: '*تابعني*', opinion: 'ما *رأيك؟*', comment: (w) => `اكتب *${w}*\nفي التعليقات` },
};
export function ending({ kind, word }, language) {
  const t = ENDINGS[language] ?? ENDINGS.en;
  if (!kind || kind === 'none') return '';
  return kind === 'comment' ? (word ? t.comment(word) : t.opinion) : t[kind];
}
