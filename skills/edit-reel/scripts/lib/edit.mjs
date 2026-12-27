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

// Little words that belong to the word after them: a caption that stops on one reads broken.
const WEAK = new Set(('a an the to of in on at for from with and or but is are was be your my our his her their its it this that not they we you i if so as by '
  + 'le la les un une des du de et ou à au aux en dans sur pour par avec ce cette ces ton ta tes mon ma mes son sa ses que qui ne pas est sont tu je il elle on nous vous c\'est '
  + 'في من على إلى الى عن مع أو او و ثم أن ان إن لا ما هذا هذه كل يا هو هي اللي بس').split(' '));
const weak = (w) => WEAK.has(w.text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''));
const size = (ws) => ws.map((w) => w.text).join(' ').length;

/** Splits a run of words into lines of even length that end where a person would breathe. */
export function splitWords(run, maxWords, maxChars) {
  const n = Math.max(Math.ceil(run.length / maxWords), Math.ceil(size(run) / maxChars)), ideal = size(run) / n;
  const best = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= run.length; end++) {
    best[end] = { cost: Infinity, from: end - 1 };
    for (let from = end - 1; from >= 0 && end - from <= maxWords; from--) {
      const g = run.slice(from, end), chars = size(g);
      if (chars > maxChars && g.length > 1) break;
      const cost = best[from].cost + ((chars - ideal) / ideal) ** 2 + (end < run.length && weak(run[end - 1]) ? 0.9 : 0) + (g.length === 1 && run.length > 1 ? (chars < 9 ? 1 : 0.3) : 0) - (end < run.length && /[,،;؛]$/.test(run[end - 1].text) ? 0.5 : 0) + 0.12;
      if (cost < best[end].cost) best[end] = { cost, from };
    }
  }
  const out = [];
  for (let end = run.length; end > 0; end = best[end].from) out.unshift(run.slice(best[end].from, end));
  return out;
}

const COUNT = /^(\d+|one|two|three|four|five|first|second|third|un|deux|trois|quatre|cinq|premièrement|أولا|أولاً|ثانيا|ثانياً|ثالثا|ثالثاً|واحد|اثنين|تنين|ثلاثة|تلاتة)[.,،:)]?$/i;

/** Caption groups, one per breath. */
export function groupCaptions(words, { maxWords = 4, maxChars = 24, pause = 0.25 } = {}) {
  const runs = [];
  words.forEach((w, i) => {
    const p = words[i - 1];
    if (!p || /[.!?؟…:]["»”]?$/.test(p.text) || w.start - p.end > pause) runs.push([]);
    runs.at(-1).push(w);
  });
  // "One." before a step stays with the step.
  for (let i = 0; i < runs.length - 1; i++) if (runs[i].length === 1 && COUNT.test(runs[i][0].text) && runs[i + 1][0].start - runs[i][0].end < 0.6) { runs[i + 1].unshift(runs[i][0]); runs.splice(i--, 1); }
  const groups = runs.flatMap((run) => splitWords(run, maxWords, maxChars));
  return groups.map((g, i) => {
    const next = groups[i + 1]?.[0].start ?? Infinity;
    return { id: 'c' + i, start: g[0].start, end: round(Math.min(next, g.at(-1).end + 0.25)), words: g };
  });
}

/** Two caption lines of about the same length, never leaving a little word alone at the end of the first. */
export function halves(words) {
  if (words.length < 2) return [words];
  let at = 0, least = Infinity;
  for (let i = 1; i < words.length; i++) {
    if (words.length === 2 && weak(words[0])) return [words];
    const cost = Math.abs(size(words.slice(0, i)) - size(words.slice(i))) + (weak(words[i - 1]) ? 5 : 0);
    if (cost < least) { least = cost; at = i; }
  }
  return [words.slice(0, at), words.slice(at)];
}
