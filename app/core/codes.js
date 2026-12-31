// Barcodes. In-shop codes are EAN-13 starting with 2: the range GS1 keeps for use inside one company.
import { western } from './norm.js';
export const checkDigit = d12 => (10 - [...d12].reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10) % 10;
export const ean = d12 => d12 + checkDigit(d12);
export const isEan13 = c => /^\d{13}$/.test(c) && ean(c.slice(0, 12)) === c;
export const isShopCode = c => isEan13(c) && c[0] === '2';
/** A steady code for a title id; `taken(code)` says whether another title has it. */
export function shopCode(id, taken = () => false) {
  for (let salt = 0; ; salt++) {
    let a = 0xcbf29ce484222325n; for (const b of new TextEncoder().encode(id + '#' + salt)) a = BigInt.asUintN(64, (a ^ BigInt(b)) * 0x100000001b3n);
    const c = ean('2' + String((a ^ (a >> 29n)) % 100000000000n).padStart(11, '0'));
    if (!taken(c)) return c;
  }
}
/** Any spelling of an ISBN -> its 13 digits, or null when it is not a valid ISBN. */
export function isbn13(raw) {
  const s = western(raw ?? '').toUpperCase().replace(/^\s*ISBN(-1[03])?:?/, '').replace(/[\s\-–‐.]/g, '');
  if (/^97[89]\d{10}$/.test(s)) return isEan13(s) ? s : null;
  if (!/^\d{9}[\dX]$/.test(s)) return null;
  const sum = [...s].reduce((t, c, i) => t + (c === 'X' ? 10 : +c) * (10 - i), 0);
  return sum % 11 ? null : ean('978' + s.slice(0, 9));
}
/** What a scanner sent: {kind:'isbn'|'shop'|'other', code} or null. */
export function readCode(raw) {
  const s = western(raw ?? '').replace(/\s/g, ''), i = isbn13(s);
  if (i) return { kind: 'isbn', code: i };
  if (isShopCode(s)) return { kind: 'shop', code: s };
  return /^\d{8,14}$/.test(s) ? { kind: 'other', code: s } : null;
}

const A = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const flip = s => [...s].map(b => 1 - b).join(''), R = A.map(flip), B = R.map(s => [...s].reverse().join(''));
const SIDE = ['AAAAAA', 'AABABB', 'AABBAB', 'AABBBA', 'ABAABB', 'ABBAAB', 'ABBBAA', 'ABABAB', 'ABABBA', 'ABBABA'];
/** The 95 bars and spaces, as a string of 1 and 0. */
export function bars(code) {
  if (!isEan13(code)) throw new Error('not an EAN-13 code');
  return '101' + [...code.slice(1, 7)].map((d, i) => (SIDE[code[0]][i] === 'A' ? A : B)[d]).join('') + '01010' + [...code.slice(7)].map(d => R[d]).join('') + '101';
}
/** The barcode as an SVG picture, quiet zones included (11 and 7 modules). Size comes from CSS. */
export function svg(code, { height = 60 } = {}) {
  const b = bars(code); let d = '';
  for (let i = 0; i < 95; i++) if (b[i] === '1') { let w = 1; while (b[i + w] === '1') w++; const long = i < 3 || i > 91 || (i > 44 && i < 50); d += `M${i + 11} 0h${w}v${height + (long ? 5 : 0)}h-${w}z`; i += w - 1; }
  const t = (x, s, n) => `<text x="${x}" y="${height + 9}" textLength="${n}">${s}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 113 ${height + 11}" direction="ltr" shape-rendering="crispEdges" role="img" aria-label="${code}"><path fill="#fff" d="M0 0h113v${height + 11}H0z"/><path d="${d}"/><g font-family="monospace" font-size="9.5">${t(2, code[0], 6)}${t(15, code.slice(1, 7), 40)}${t(62, code.slice(7), 40)}</g></svg>`;
}
