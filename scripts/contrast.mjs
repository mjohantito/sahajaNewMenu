// WCAG contrast check for the design tokens. Run: node scripts/contrast.mjs
// Keep these values in sync with src/styles/tokens.css.
const lum = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

const themes = {
  light: {
    bg: '#FFFADD', surface: '#F3EDC8', surface2: '#E9E2B8', text: '#1F2A24', muted: '#526158',
    primary: '#2E7155', onPrimary: '#FFFADD', accent: '#A52A3F', onAccent: '#FFFADD',
  },
  dark: {
    bg: '#0F1A15', surface: '#17251E', surface2: '#1F3128', text: '#FFFADD', muted: '#A9B8AE',
    primary: '#FFFADD', onPrimary: '#0F1A15', accent: '#E8728A', onAccent: '#0F1A15',
  },
};

// [foreground, background, minimum ratio]
const pairs = [
  ['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text', 'surface2', 4.5],
  ['muted', 'bg', 4.5], ['muted', 'surface', 4.5], ['muted', 'surface2', 4.5],
  ['onPrimary', 'primary', 4.5], ['onAccent', 'accent', 4.5],
  ['accent', 'bg', 4.5], ['accent', 'surface', 4.5], ['accent', 'surface2', 4.5],
  ['primary', 'bg', 3], ['primary', 'surface', 3], // selected outline (non-text, 3:1)
];

let failed = 0;
for (const [name, t] of Object.entries(themes)) {
  for (const [fg, bg, min] of pairs) {
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(5)} ${fg.padEnd(9)} on ${bg.padEnd(8)} ${r.toFixed(2)} (min ${min})`);
  }
}
process.exit(failed ? 1 : 0);
