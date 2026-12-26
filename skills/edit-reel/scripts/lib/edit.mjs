// Turns a recording and its transcript into an edit: what to keep, and when each word lands.
const round = (n) => Math.round(n * 1000) / 1000;

/** Speech spans in mono samples. The threshold adapts to how noisy the room is. */
export function findSpeech(samples, rate, { minSilence = 0.3, minSpeech = 0.12 } = {}) {
  const hop = Math.round(rate * 0.02);
  const db = [];
  for (let i = 0; i + hop <= samples.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + hop; j++) sum += samples[j] * samples[j];
    db.push(10 * Math.log10(sum / hop + 1e-10));
  }
  if (!db.length) return [];
  const sorted = [...db].sort((a, b) => a - b);
  const floor = Math.max(-75, sorted[Math.floor(sorted.length * 0.05)]);
  const loud = sorted[Math.floor(sorted.length * 0.95)];
  const limit = floor + (loud - floor) * 0.4;
  const spans = [];
  const sec = hop / rate;
  db.forEach((d, i) => {
    if (d < limit) return;
    const start = i * sec, end = start + sec, last = spans.at(-1);
    if (last && start - last.end < minSilence) last.end = end;
    else spans.push({ start, end });
  });
  return spans.filter((s) => s.end - s.start >= minSpeech).map((s) => ({ start: round(s.start), end: round(s.end) }));
}

/** Words with start and end, from whisper.cpp full JSON made with -dtw and one word per segment. */
export function wordsFromWhisper(json, speech) {
  const raw = json.transcription
    .map((s) => ({
      text: s.text.trim(),
      mark: Math.max(...(s.tokens ?? []).filter((t) => !/^[\s\p{P}]*$/u.test(t.text ?? 'x')).map((t) => t.t_dtw ?? -1), -1) / 100,
      from: (s.offsets?.from ?? 0) / 1000,
    }))
    .filter((w) => w.text && !/^[\[(♪].*[\])♪]$/.test(w.text));
  const words = [];
  let prev = null;
  for (const w of raw) {
    const at = w.mark > 0 ? w.mark : w.from;
    const span = nearest(speech, at);
    const start = prev && prev.span === span ? prev.word.end : span.start;
    const word = { id: 'w' + words.length, text: w.text, start: round(start), end: round(Math.min(Math.max(at, start + 0.06), span.end)) };
    if (prev && prev.span !== span) prev.word.end = round(prev.span.end);
    words.push(word);
    prev = { word, span };
  }
  if (prev) prev.word.end = round(prev.span.end);
  return words;
}

function nearest(spans, t) {
  let best = spans[0], gap = Infinity;
  for (const s of spans) {
    const d = t < s.start ? s.start - t : t > s.end ? t - s.end : 0;
    if (d < gap) { gap = d; best = s; }
  }
  return best;
}

const plain = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

/** One segment per stretch of speech, with failed takes and wordless noise marked keep: false. */
export function planSegments(words, speech, duration, { before = 0.08, after = 0.14 } = {}) {
  const segs = speech.map((s, i) => {
    const own = words.filter((w) => (w.start + w.end) / 2 >= s.start && (w.start + w.end) / 2 <= s.end);
    const lo = i ? (speech[i - 1].end + s.start) / 2 : 0;
    const hi = speech[i + 1] ? (s.end + speech[i + 1].start) / 2 : duration;
    return {
      id: 's' + i, start: round(Math.max(lo, s.start - before)), end: round(Math.min(hi, s.end + after)),
      text: own.map((w) => w.text).join(' '), keep: own.length > 0, why: own.length ? '' : 'no words in it',
    };
  });
  for (let i = 0; i < segs.length; i++) {
    const a = segs[i].text.split(' ').map(plain).filter(Boolean);
    if (!a.length) continue;
    for (const later of segs.slice(i + 1, i + 3)) {
      const b = later.text.split(' ').map(plain).filter(Boolean);
      let same = 0;
      while (same < a.length && same < b.length && a[same] === b[same]) same++;
      if (same >= 3 && same >= a.length * 0.5) { segs[i].keep = false; segs[i].why = `said again in ${later.id}`; break; }
    }
  }
  return segs;
}

/** Word times on the finished timeline, once dropped segments are gone. */
export function retime(words, segments) {
  const out = [], cuts = [];
  let at = 0;
  for (const s of segments.filter((x) => x.keep)) {
    if (at) cuts.push(round(at));
    for (const w of words) {
      const mid = (w.start + w.end) / 2;
      if (mid < s.start || mid > s.end) continue;
      out.push({ ...w, start: round(at + Math.max(0, w.start - s.start)), end: round(at + Math.min(s.end, w.end) - s.start) });
    }
    at += s.end - s.start;
  }
  return { words: out, cuts, duration: round(at) };
}

/** Caption groups. A long sentence is split evenly so no group is left with one stray word. */
export function groupCaptions(words, { maxWords = 4, maxChars = 24, pause = 0.25, cuts = [] } = {}) {
  const runs = [];
  words.forEach((w, i) => {
    const p = words[i - 1];
    if (!p || /[.!?؟…:]["»”]?$/.test(p.text) || w.start - p.end > pause || cuts.some((c) => p.start < c && c <= w.start)) runs.push([]);
    runs.at(-1).push(w);
  });
  const groups = runs.flatMap((run) => {
    const chars = run.map((w) => w.text).join(' ').length;
    const n = Math.max(Math.ceil(run.length / maxWords), Math.ceil(chars / maxChars));
    const size = Math.ceil(run.length / n);
    const out = [];
    let cur = [];
    for (const w of run) {
      if (cur.length && (cur.length >= size || [...cur, w].map((x) => x.text).join(' ').length > maxChars)) { out.push(cur); cur = []; }
      cur.push(w);
    }
    out.push(cur);
    return out;
  });
  return groups.map((g, i) => {
    const next = groups[i + 1]?.[0].start ?? Infinity;
    return { id: 'c' + i, start: g[0].start, end: round(Math.min(next, g.at(-1).end + 0.25)), words: g };
  });
}
