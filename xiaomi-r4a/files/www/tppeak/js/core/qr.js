// QR-Code im Browser: Die Bibliothek (js/vendor/qrcode-generator) liefert nur das Punktmuster,
// gezeichnet wird hier als SVG. Nichts verlässt das Gerät.
import { svg } from './svg.js';

const LIBRARY = 'js/vendor/qrcode-generator/qrcode.js';
const QUIET = 4; // Ruhezone in Modulen, wie vom Standard verlangt
let loading = null;

/** Lädt die Bibliothek einmal nach (klassisches Skript, definiert window.qrcode). */
export function loadLibrary() {
  if (globalThis.qrcode) return Promise.resolve(globalThis.qrcode);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = LIBRARY;
    script.onload = () => (globalThis.qrcode ? resolve(globalThis.qrcode) : reject(new Error('qrcode fehlt')));
    script.onerror = () => { loading = null; reject(new Error('qrcode nicht ladbar')); };
    document.head.append(script);
  });
  return loading;
}

/**
 * Erzeugt die Punktmatrix. Stufe M (mehr Fehlerkorrektur) bevorzugt, sonst L.
 * Ergebnis: { size, level, dark(row, column) } oder null, wenn der Text nicht in einen QR-Code passt.
 */
export function buildMatrix(qrcode, text) {
  for (const level of ['M', 'L']) {
    try {
      const code = qrcode(0, level);
      code.addData(text, 'Byte');
      code.make();
      return { size: code.getModuleCount(), level, dark: (r, c) => code.isDark(r, c) };
    } catch { /* zu lang für diese Stufe */ }
  }
  return null;
}

/** Zeichnet die Matrix als SVG (schwarz auf weiß, mit Ruhezone). Gibt null zurück, wenn der Text nicht passt. */
export function qrSvg(matrix, pixels = 280) {
  if (!matrix) return null;
  const full = matrix.size + QUIET * 2;
  let path = '';
  for (let r = 0; r < matrix.size; r++) {
    let c = 0;
    while (c < matrix.size) {
      if (!matrix.dark(r, c)) { c++; continue; }
      let end = c;
      while (end < matrix.size && matrix.dark(r, end)) end++;
      path += `M${c + QUIET} ${r + QUIET}h${end - c}v1h${c - end}z`;
      c = end;
    }
  }
  return svg('svg', { viewBox: `0 0 ${full} ${full}`, width: pixels, height: pixels, role: 'img', 'shape-rendering': 'crispEdges' },
    svg('rect', { width: full, height: full, fill: '#fff' }),
    svg('path', { d: path, fill: '#000' }));
}
