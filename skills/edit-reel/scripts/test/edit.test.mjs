import test from 'node:test';
import assert from 'node:assert/strict';
import { findSpeech, wordsFromWhisper, planSegments, retime, groupCaptions } from '../lib/edit.mjs';

const RATE = 16000;
// tone where the "voice" is, faint hiss everywhere
function audio(seconds, voiced, hiss = 0.002) {
  const a = new Float32Array(seconds * RATE);
  for (let i = 0; i < a.length; i++) {
    const t = i / RATE;
    a[i] = hiss * (((i * 7919) % 200) / 100 - 1);
    if (voiced.some(([s, e]) => t >= s && t < e)) a[i] += 0.3 * Math.sin(i * 0.08);
  }
  return a;
}
const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('speech is found between pauses, in a quiet and in a noisy room', () => {
  for (const hiss of [0.0005, 0.02]) {
    const s = findSpeech(audio(6, [[1, 2.5], [4, 5]], hiss), RATE);
    assert.equal(s.length, 2);
    near(s[0].start, 1); near(s[0].end, 2.5); near(s[1].start, 4); near(s[1].end, 5);
  }
});

test('a short breath inside a sentence does not split it', () => {
  assert.equal(findSpeech(audio(4, [[1, 1.8], [1.95, 3]]), RATE).length, 1);
});

test('first word starts when the voice starts, last word ends when it ends', () => {
  const seg = (text, dtw) => ({ text, tokens: [{ t_dtw: dtw }] });
  const w = wordsFromWhisper({ transcription: [seg('', -1), seg(' Hello', 130), seg(' there.', 170), seg(' Bye.', 420)] },
    [{ start: 1, end: 2 }, { start: 4, end: 4.6 }]);
  assert.deepEqual(w.map(x => [x.id, x.text, x.start, x.end]),
    [['w0', 'Hello', 1, 1.3], ['w1', 'there.', 1.3, 2], ['w2', 'Bye.', 4, 4.6]]);
});

const W = (list) => list.map(([text, start, end], i) => ({ id: 'w' + i, text, start, end }));

test('a sentence that was started again is dropped and the good take is kept', () => {
  const words = W([['The', 0, .2], ['problem', .2, .5], ['is', .5, .6], ['not', .6, .9],
    ['The', 2, 2.2], ['problem', 2.2, 2.5], ['is', 2.5, 2.6], ['not', 2.6, 2.9], ['content.', 2.9, 3.4],
    ['Try', 5, 5.2], ['this.', 5.2, 5.6]]);
  const s = planSegments(words, [{ start: 0, end: .9 }, { start: 2, end: 3.4 }, { start: 5, end: 5.6 }], 7);
  assert.deepEqual(s.map(x => x.keep), [false, true, true]);
  assert.match(s[0].why, /said again/);
});

test('two different sentences with the same opening are both kept', () => {
  const words = W([['This', 0, .2], ['is', .2, .3], ['red.', .3, .8], ['This', 2, 2.2], ['is', 2.2, 2.3], ['blue.', 2.3, 2.8]]);
  assert.deepEqual(planSegments(words, [{ start: 0, end: .8 }, { start: 2, end: 2.8 }], 4).map(x => x.keep), [true, true]);
});

test('noise with no words in it is dropped', () => {
  const s = planSegments(W([['Hi.', 2, 2.5]]), [{ start: 0, end: .4 }, { start: 2, end: 2.5 }], 3);
  assert.deepEqual(s.map(x => x.keep), [false, true]);
});

test('words move to their place in the cut video', () => {
  const words = W([['One.', 1, 1.5], ['bad', 3, 3.4], ['Two.', 6, 6.5]]);
  const segs = [{ start: .9, end: 1.6, keep: true }, { start: 2.9, end: 3.5, keep: false }, { start: 5.9, end: 6.6, keep: true }];
  const r = retime(words, segs);
  assert.deepEqual(r.words.map(w => w.text), ['One.', 'Two.']);
  near(r.words[0].start, .1, .001); near(r.words[1].start, .8, .001); near(r.duration, 1.4, .001);
});

test('captions break at sentence ends and pauses, never over the word limit', () => {
  const words = W([['Start', 0, .3], ['with', .3, .5], ['the', .5, .6], ['big', .6, .8], ['result.', .8, 1.2], ['Two.', 1.25, 1.6], ['Go', 2.4, 2.6]]);
  const g = groupCaptions(words, { maxWords: 4, maxChars: 30 });
  assert.deepEqual(g.map(x => x.words.map(w => w.text).join(' ')), ['Start with the', 'big result.', 'Two.', 'Go']);
  for (let i = 1; i < g.length; i++) assert.ok(g[i].start >= g[i - 1].end);
});

test('a full stop timed after the pause does not drag its word into the next sentence', () => {
  const w = wordsFromWhisper({ transcription: [
    { text: ' result.', tokens: [{ text: ' result', t_dtw: 180 }, { text: '.', t_dtw: 390 }] },
    { text: ' Two.', tokens: [{ text: ' Two', t_dtw: 430 }, { text: '.', t_dtw: 455 }] },
  ] }, [{ start: 1, end: 2 }, { start: 4, end: 4.6 }]);
  assert.deepEqual(w.map(x => [x.start, x.end]), [[1, 2], [4, 4.6]]);
});

test('a caption never runs over a cut, even when the transcript has no punctuation', () => {
  const words = W([["don't", 0, .3], ['grow', .3, .6], ['the', .62, .8], ['problem', .8, 1.2]]);
  const g = groupCaptions(words, { maxWords: 4, maxChars: 30, cuts: [.61] });
  assert.deepEqual(g.map(x => x.words.map(w => w.text).join(' ')), ["don't grow", 'the problem']);
});
