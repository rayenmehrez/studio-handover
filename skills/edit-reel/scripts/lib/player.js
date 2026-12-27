// Draws the graphics for any moment t. No clock of its own: the same t always gives the same frame.
(() => {
  const S = window.REEL, clamp = (n) => Math.min(1, Math.max(0, n)), ease = (p) => 1 - Math.pow(1 - p, 4), mix = (a, b, k) => a + (b - a) * k;
  const smooth = (p) => p * p * (3 - 2 * p);
  // Lands a little too far and settles, like a real thing would.
  const spring = (s) => (s <= 0 ? 0 : s > 1.2 ? 1 : 1 - Math.exp(-7 * s) * Math.cos(11 * s));
  const all = (q) => [...document.querySelectorAll(q)], $ = (id) => document.getElementById(id), root = $('root');
  const timed = all('[data-in]').map((el) => ({ el, a: +el.dataset.in, b: +el.dataset.out, cap: el.classList.contains('cap') }));
  const words = all('[data-say]').map((el) => ({ el, a: +el.dataset.say, box: el.closest('[data-in]') }));
  const own = (el) => { const x = el.closest('[data-in]'); return { el, a: +x.dataset.in, b: +x.dataset.out }; };
  const counts = all('[data-count]').map((el) => ({ ...own(el), to: +el.dataset.count }));
  const lates = all('[data-late]').map((el) => ({ ...own(el), k: +el.dataset.late, wait: 'soon' in el.dataset ? 0 : 0.3 }));
  const types = all('[data-type]').map((el) => ({ ...own(el), text: [...el.dataset.type] }));
  const cams = all('.cam'), foot = $('foot'), pop = $('pop'), mat = $('mat'), wipe = $('wipe');
  // Cards with a short pause between them count as one, so the picture does not jump up and down again.
  const spans = (list) => { const l = list.map((x) => ({ ...x })); for (let i = l.length - 1; i > 0; i--) if (l[i].a - l[i - 1].b < 1.3) { l[i - 1].b = Math.max(l[i].b, l[i - 1].b); l.splice(i, 1); } return l; };
  const boxes = timed.filter((x) => !x.cap).map(({ el, a, b }) => ({ a, b, big: el.classList.contains('big') })).sort((x, y) => x.a - y.a);
  const busy = spans(boxes), big = spans(boxes.filter((x) => x.big));
  const hidden = (t) => S.wipes.some((w) => Math.abs(w - t) < 0.12);
  // Behind a wipe things change at once, otherwise they glide.
  const weight = (list, t) => Math.max(0, ...list.map(({ a, b }) => Math.min(hidden(a) ? +(t >= a) : a <= 0 ? 1 : ease(clamp((t - a + 0.15) / 0.5)), hidden(b) ? +(t < b) : 1 - ease(clamp((t - b + 0.1) / 0.45)))));
  all('[data-fit]').forEach((el) => {
    const max = +el.dataset.fit; let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > max && size > 34) el.style.fontSize = (size -= 2) + 'px';
  });
  const grow = S.reveal === 'grow' ? words.filter(({ el }) => el.classList.contains('w')) : [];

  function draw(t) {
    const set = (el, k, v) => el.style.setProperty(k, v);
    set(root, '--t', t.toFixed(3));
    for (const { el, a } of grow) el.style.display = t >= a - 0.04 ? '' : 'none';
    for (const { el, a, b, cap } of timed) {
      const on = t >= a && t < b;
      el.style.visibility = on ? 'visible' : 'hidden';
      if (!on) continue;
      const leave = cap ? 0.07 : S.leave;
      set(el, '--in', ease(clamp((t - a) / (cap ? S.cap : S.enter))));
      set(el, '--pop', spring((t - a) / (cap ? 0.75 : 1)));
      set(el, '--out', clamp((t - (b - leave)) / leave));
      set(el, '--life', clamp((t - a) / (b - a)));
    }
    for (const { el, a } of words) {
      const s = t - a + 0.04;
      set(el, '--on', ease(clamp(s / S.word))); set(el, '--pop', spring(s)); set(el, '--late', ease(clamp((s - 0.4) / 0.28))); set(el, '--age', Math.max(0, s).toFixed(3));
    }
    for (const { el, a, b, k, wait } of lates) set(el, '--late', spring(t - a - wait - k * Math.min(1.6, (b - a) * 0.5)));
    for (const { el, a, b, text } of types) el.textContent = text.slice(0, Math.round(text.length * clamp((t - a - 0.2) / Math.min(1.5, (b - a) * 0.55)))).join('');
    for (const { el, to, a } of counts) {
      // A small number would only show wrong numbers on its way up.
      const n = Math.abs(to) < 10 ? to : to * (0.4 + 0.6 * ease(clamp((t - a) / 0.8)));
      el.textContent = (Number.isInteger(to) ? Math.round(n) : n.toFixed(1)).toLocaleString('en-US');
    }
    const wBusy = weight(busy, t), wBig = weight(big, t);
    set(root, '--busy', wBusy); set(root, '--big', wBig); set(root, '--p', clamp(t / S.duration));
    set(root, '--dusk', Math.max(0, ...S.dusk.map(({ a, b }) => Math.min(smooth(clamp((t - a) / 0.5)), 1 - smooth(clamp((t - b) / 0.5))))));
    const shot = S.shots.findLast((s) => t >= s.at) ?? S.shots[0], scene = S.scenes.findLast((s) => t >= s) ?? 0, step = S.scenes.indexOf(scene);
    root.dataset.scene = step % S.patterns;
    set(root, '--hop', scene === 0 ? 1 : spring((t - scene) * 1.1));
    set(root, '--turn', step % 2 ? 1 : -1);

    // The person: one place at rest, another while a card needs the room, and a small push on every cut.
    const w = S.moveOn === 'busy' ? wBusy : wBig, A = S.rest, B = S.stage, P = {};
    for (const k in A) P[k] = mix(A[k], B[k], w);
    const since = t - shot.at, zoom = shot.scale + S.drift * clamp(since / shot.length) + (shot.at > 0 ? 0.05 * Math.exp(-since * 9) : 0.16 * Math.exp(-since * 5));
    const px = P.x + S.eye.x * P.s, py = P.y + S.eye.y * P.s, s = P.s * mix(zoom, 1 + (zoom - 1) * S.stageZoom, w);
    const at = `translate(${(px - S.eye.x * s).toFixed(2)}px,${(py - S.eye.y * s).toFixed(2)}px) scale(${s.toFixed(4)})`;
    for (const c of cams) c.style.transform = at;
    const rect = (top) => `inset(${top.toFixed(1)}px ${P.r.toFixed(1)}px ${P.b.toFixed(1)}px ${P.l.toFixed(1)}px round ${P.rad.toFixed(1)}px)`;
    if (foot) foot.style.clipPath = rect(P.t);
    if (pop) pop.style.clipPath = S.free ? 'none' : rect(S.popout ? Math.min(P.t, py - S.eye.y * s) : P.t);
    if (mat) Object.assign(mat.style, { left: P.l + 'px', right: P.r + 'px', top: P.t + 'px', bottom: P.b + 'px', borderRadius: P.rad + 'px' });
    set(root, '--cap', P.cap.toFixed(1) + 'px'); set(root, '--top', P.t.toFixed(1) + 'px');
    const near = S.wipes.find((x) => Math.abs(t - x) < 0.42);
    if (wipe) { wipe.style.visibility = near === undefined ? 'hidden' : 'visible'; if (near !== undefined) set(wipe, '--w', ((t - near) / 0.84 + 0.5).toFixed(4)); }
    // A quick smear when the picture changes, where the style asks for it.
    const smear = S.smear ? Math.max(0, ...S.shots.slice(1).map((x) => 1 - Math.abs(t - x.at) / 0.09)) : 0;
    if (foot) foot.style.filter = smear > 0 ? `blur(${(smear * S.smear).toFixed(1)}px)` : '';
  }
  window.addEventListener('hf-seek', (e) => draw(e.detail.time));
  draw(0);
})();
