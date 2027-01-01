// Invented answers for trying the screens without a server. No real book is named here.
const T = [['حديقة الغيم', 'سالم المرجان'], ['رسائل من ميناء بعيد', 'نورة الساحل'], ['كتاب الضوء الصغير', 'هدى النخيل'], ['آخر قطار إلى الواحة', 'فهد الريحان'], ['بيت على حافة الكلام', ''], ['ساعات الرمل', 'ليان الوادي'], ['ما نسيه البحر', 'ماجد السدرة'], ['خرائط العطر', 'ريم الجزيرة'], ['صوت بلا نافذة', 'ناصر الفيروز'], ['The Paper Lantern', 'Mira Holt'], ['دفتر القمر', 'سارة الندى'], ['عائلة الحبر', 'يوسف القيصوم'], ['شتاء في السوق', 'أمل الياسمين']];
let at = 0;
export async function read(pics, hint) {
  await new Promise(r => setTimeout(r, 900));
  if (hint === 'one') return pics.map(() => { const [t, a] = T[at++ % T.length]; return [{ t, a, sure: true, box: [60, 380, 940, 620] }]; });
  const N = 7, start = at; at += 3;
  return pics.map((_, f) => Array.from({ length: N }, (_, i) => { const k = start + f * 4 + i, [t, a] = T[k % T.length], w = 1000 / N; return { t: k % 6 === 4 ? '' : t, a: k % 6 === 4 ? '' : a, sure: k % 6 !== 4 && k % 6 !== 1, box: [120, 1000 - (i + 1) * w, 900, 1000 - i * w] }; }));
}
// ---- the same door as the real reader: text in the shape that was asked for
const LIST = [['أبواب الضباب', 'هند القمري', 'دار الغيمة', '', '3', '45', '220', 'رواية'], ['سيرة نجار', 'مازن الفنار', 'دار المنارة', '', '2', '50', '310', 'سيرة'], ['خرائط الماء', 'ليان السحاب', 'بيت الورق', '', '1', '60', '180', ''], ['حكمة الظل', 'راشد البيدر', 'دار الغيمة', '', '2', '40', '260', 'فلسفة']];
const HINTS = [[/سيرة|مذكرات|يوميات/, /سير/], [/رواي|قص/, /رواية/], [/شعر|لغة|أدب/, /لغة/], [/تاريخ|رحل|خرائط|مدينة/, /تاريخ/], [/فلسف|فكر|حكمة/, /فلسفة/], [/إدارة|مال|عادات|نجاح|دليل/, /تطوير/], [/فقه|تفسير|حديث/, /شرعية/], [/مجتمع|سياس|اقتصاد/, /اجتماعية/]];
export async function answer(task, input) {
  if (task === 'readSpines') return JSON.stringify({ pictures: (await read(input.pics, input.hint)).map(v => ({ books: v.map(({ t, a, ...x }) => ({ title: t, author: a, ...x })) })) });
  await new Promise(r => setTimeout(r, 700)); const F = ['title', 'author', 'publisher', 'isbn', 'quantity', 'price', 'pages', 'subject'];
  if (task === 'librarian') { const add = /أضف|add/i.test(input.q); return JSON.stringify({ say: add ? 'البطاقة جاهزة.' : 'هذه أقرب الكتب.', action: add ? 'add' : 'light', books: add ? [] : [0, 1, 2], title: '', author: '', copies: 0, shelf: 'none', row: 0, page: 'none' }); }
  if (task === 'findSubjects') return JSON.stringify({ ids: ['novel'] });
  if (task === 'readList') return JSON.stringify({ rows: LIST.map(v => Object.fromEntries(v.map((x, i) => [F[i], x]))), end: true });
  return JSON.stringify({ books: input.titles.map((x, i) => { const w = `${x.sub ?? ''} ${x.t}`, h = HINTS.find(([a, s]) => a.test(w) && input.sections.some(q => s.test(q.name))), s = h ? input.sections.find(q => h[1].test(q.name)) : input.sections[i % input.sections.length]; return { i, section: s.id, sure: !!h, why: h ? 'من العنوان والموضوع' : 'العنوان لا يكفي' }; }) });
}
