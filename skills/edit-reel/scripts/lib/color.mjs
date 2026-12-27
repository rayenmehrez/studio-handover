// Keeps brand colours readable: the same colour, made lighter for dark places and darker for light ones.
const rgb = (h) => h.replace('#', '').match(/../g).map((x) => parseInt(x, 16));
const hex = (c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
export const luminance = (h) => rgb(h).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export function readable(color, on, least = 4.5) {
  const to = luminance(on) < 0.2 ? 255 : 0;
  let c = rgb(color);
  for (let i = 0; i < 40 && contrast(hex(c), on) < least; i++) c = c.map((v) => v + (to - v) * 0.08);
  return hex(c);
}
export const inkOn = (color) => (contrast('#141414', color) >= contrast('#FFFFFF', color) ? '#141414' : '#FFFFFF');
