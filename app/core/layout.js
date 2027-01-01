// Where the shop's bookcases stand, in metres (see PLAN.md: wall a, c, d, e), and the sign over each. No book data here.
const r = n => Math.round(n * 1000) / 1000;
export const SIGNS = ['العلوم الاجتماعية والسياسية', 'التراجم والسير', 'اللغة والأدب', 'القصة والرواية', 'القصة والرواية', 'تطوير الذات، الإدارة والأعمال', 'منشورات ضفة', 'العلوم الشرعية', 'الفلسفة والفكر', 'الفلسفة والفكر', 'كتب النوادر', 'التاريخ والجغرافيا'];
/** Twelve bookcases: 1-6 along the long wall, 7-9 facing it, 10-12 the reading corner at the far end by the exit door
 *  (10 on its left, 11 the half circle at its end, 12 on its right, facing 10). `rows` are the counted ones; every bookcase but 11 also has a
 *  board on top (row 11) and all have a cupboard below (row 12), see order.js. */
export const LAYOUT = [
  ...[0, 1, 2, 3, 4, 5].map(k => ({ rows: k === 2 ? 6 : 5, wall: 'a', x0: r(-1.285 * k), x1: r(1.24 - 1.285 * k) })),
  ...[0, 1, 2].map(k => ({ rows: 5, wall: 'c', x0: r(-6.585 - 1.285 * k), x1: r(-5.345 - 1.285 * k) })),
  { rows: 5, wall: 'c', x0: -10.5, x1: -9.25 }, { rows: 7, wall: 'e', x0: 4.45, x1: 5.48 }, { rows: 5, wall: 'd', x0: -10.5, x1: -9.25 },
].map((x, i) => ({ id: String(i + 1), label: String(i + 1), section: SIGNS[i], ...x }));
/** The stepped tables, each side a place of its own, the black stand, and the niches under the counter. Their steps are rows 13, 14, 15: they take no part in the alphabet. */
export const DISPLAY = [...[1, 2, 3, 4].map(k => [20 + k, `ط1-${k}`, `طاولة المختارات، الجهة ${k}`]), ...[1, 2, 3, 4].map(k => [30 + k, `ط2-${k}`, `طاولة الهدايا، الجهة ${k}`]), [41, 'ح', 'الحامل الأسود'], [42, 'ك', 'رفوف الكاشير']].map(([id, label, section]) => ({ id: String(id), label, section, rows: 3, wall: 't' }));
export const isDisplay = id => +id > 20 && +id < 50;
/** Centimetres of boards in a row, where a bookcase differs from the usual 123.7: 11 is a half circle, open in the middle from row 4 down. */
export const rowCm = (shelf, row) => isDisplay(shelf) ? +shelf === 42 ? +row === 13 ? 163 : 252 : +shelf === 41 ? 60 : 100 : ({ 10: 129.7, 11: row < 4 ? 228.4 : 125.1, 12: 115.7 })[shelf] ?? 123.7;
