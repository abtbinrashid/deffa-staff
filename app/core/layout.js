// Where the shop's bookcases stand, in metres (see PLAN.md: wall a, c, d, e), and the sign over each. No book data here.
const r = n => Math.round(n * 1000) / 1000;
export const SIGNS = ['العلوم الاجتماعية والسياسية', 'التراجم والسير', 'اللغة والأدب', 'القصة والرواية', 'القصة والرواية', 'تطوير الذات، الإدارة والأعمال', 'منشورات ضفة', 'العلوم الشرعية', 'الفلسفة والفكر', 'الفلسفة والفكر', 'كتب النوادر', 'التاريخ والجغرافيا'];
/** Twelve bookcases: 1-6 along the long wall, 7-9 facing it, 10-12 the reading corner at the far end by the exit door
 *  (10 on its left, 11 the half circle at its end, 12 on its right, facing 10). */
export const LAYOUT = [
  ...[0, 1, 2, 3, 4, 5].map(k => ({ rows: k === 2 ? 6 : 5, wall: 'a', x0: r(-1.285 * k), x1: r(1.24 - 1.285 * k) })),
  ...[0, 1, 2].map(k => ({ rows: 6, wall: 'c', x0: r(-6.585 - 1.285 * k), x1: r(-5.345 - 1.285 * k) })),
  { rows: 6, wall: 'c', x0: -10.5, x1: -9.25 }, { rows: 6, wall: 'e', x0: 4.45, x1: 5.48 }, { rows: 6, wall: 'd', x0: -10.5, x1: -9.25 },
].map((x, i) => ({ id: String(i + 1), label: String(i + 1), section: SIGNS[i], ...x }));
