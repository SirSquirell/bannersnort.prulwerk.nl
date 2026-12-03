// Loads Google's material-color-utilities (HCT, tonal palettes) and hands it to the app.
// If the CDN fails, the app starts anyway and theme.js falls back to MUI's own colour helpers.
try {
  const m = await import('https://cdn.jsdelivr.net/npm/@material/material-color-utilities@0.3.0/+esm');
  window.MCU = { Hct: m.Hct, TonalPalette: m.TonalPalette, argbFromHex: m.argbFromHex, hexFromArgb: m.hexFromArgb };
} catch (err) {
  console.warn('material-color-utilities not loaded, using MUI fallback', err);
}
window.__mcuDone = true;
window.dispatchEvent(new Event('mcu-ready'));
