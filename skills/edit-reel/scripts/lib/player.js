// Draws the graphics for any moment t. No clock of its own: the same t always gives the same frame.
(() => {
  const S = window.REEL, ease = (p) => 1 - Math.pow(1 - p, 4), clamp = (n) => Math.min(1, Math.max(0, n));
  const timed = [...document.querySelectorAll('[data-in]')].map((el) => ({ el, a: +el.dataset.in, b: +el.dataset.out }));
  const words = [...document.querySelectorAll('[data-say]')].map((el) => ({ el, a: +el.dataset.say }));
  const root = document.getElementById('root');
  const counts = [...document.querySelectorAll('[data-count]')].map((el) => ({ el, to: +el.dataset.count, a: +el.closest('[data-in]').dataset.in }));
  const boxes = timed.filter(({ el }) => !el.classList.contains('cap'));
  const cam = document.getElementById('cam');
  // Long lines shrink to fit instead of leaving the safe area.
  document.querySelectorAll('[data-fit]').forEach((el) => {
    const max = +el.dataset.fit;
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > max && size > 34) el.style.fontSize = (size -= 2) + 'px';
  });
  function draw(t) {
    for (const { el, a, b } of timed) {
      const on = t >= a && t < b;
      el.style.visibility = on ? 'visible' : 'hidden';
      if (!on) continue;
      el.style.setProperty('--in', ease(clamp((t - a) / S.enter)));
      el.style.setProperty('--out', clamp((t - (b - S.leave)) / S.leave));
      el.style.setProperty('--life', clamp((t - a) / (b - a)));
    }
    for (const { el, a } of words) el.style.setProperty('--on', ease(clamp((t - a + 0.04) / S.word)));
    for (const { el, to, a } of counts) {
      const n = to * ease(clamp((t - a) / 1.1));
      el.textContent = (Number.isInteger(to) ? Math.round(n) : n.toFixed(1)).toLocaleString('en-US');
    }
    // --busy goes to 1 while a title or card is up, so a style can make room for it.
    const busy = Math.max(0, ...boxes.map(({ a, b }) => Math.min(ease(clamp((t - a + 0.15) / 0.45)), 1 - ease(clamp((t - b + 0.1) / 0.4)))));
    root.style.setProperty('--busy', busy);
    root.style.setProperty('--p', clamp(t / S.duration));
    const shot = S.shots.findLast((s) => t >= s.at) ?? S.shots[0];
    root.dataset.scene = S.shots.indexOf(shot) % S.scenes;
    cam.style.transform = `scale(${shot.scale + S.drift * clamp((t - shot.at) / shot.length)})`;
  }
  window.addEventListener('hf-seek', (e) => draw(e.detail.time));
  draw(0);
})();
