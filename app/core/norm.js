// Letters and the shelf order of titles. Same results as norm() and key() in shelf-3d/excel_link.py.
const L = 'ءابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const RANK = new Map([...L].map((c, i) => [c, i + 1]));
const SAME = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي', 'ڤ': 'ف' };
const MARKS = /[\u064b-\u0652ـ]/g;

export const norm = t => t.replace(MARKS, '').replace(/[أإآىةؤئڤ]/g, c => SAME[c]);

const memo = new Map();
export function key(t) {
  let k = memo.get(t);
  if (k) return k;
  // the shop's rule (owner, 1 Jan 2027): only the first letter counts; every alif is one letter, «ال» too; inside a letter any order is right
  k = [999]; for (const x of norm(t)) { const r = RANK.get(x); if (r) { k = [r]; break; } }
  if (memo.size > 20000) memo.clear();
  memo.set(t, k);
  return k;
}
export function cmp(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}
export const byTitle = (s, t) => cmp(key(s), key(t));

export const western = s => String(s).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0);
/** The form used to decide "is this the same title": letters and digits only, one space between words. */
export const plain = t => western(norm(String(t ?? ''))).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A title without «كتاب», «رواية», «The» or «ال» in front: «كتاب التوحيد» and «التوحيد» are one book. */
export const bare = t => plain(t).replace(/^(كتاب|روايه|the|a|an) (?=.)/, '').replace(/^ال(?=..)/, '');
const VOL = /^( و?(\d+|[ivx]+|ج|م|جزء|الجزء|مجلد|المجلد|part|vol|volume|الاول|الثاني|الثالث|الرابع))+$/; // only which volume it is
/** Is this title the one somebody named? A longer title counts only after two words or more («… الجزء الأول»), or when the writer is right. */
export const named = (title, name, writer = false) => { const x = bare(title), n = bare(name); return !!n && (x === n || x.startsWith(n + ' ') && (writer || VOL.test(x.slice(n.length)) || n.includes(' ') && !/^ (في|بين|عند) /.test(x.slice(n.length))) || writer && x.length > 2 && (' ' + n + ' ').includes(' ' + x + ' ')); };
/** The book a sentence names outright («كتاب التوحيد», "book called X"), or ''. «كتاب عن …» names a subject, not a book. */
export const wanted = text => { const m = /(?:^|\s)((?:كتاب|رواية)\s+(?:(?:اسمه|اسمها|بعنوان)\s+\S.*|ال\S.*))$/.exec(text.replace(/[؟?!.،"«»]+/g, ' ').trim()) ?? /(?:book|novel)\s+(?:called|named|titled)\s+(.+)$/i.exec(text.replace(/[?!."“”]+/g, ' ').trim()); return m ? m[1].replace(/^(كتاب|رواية)\s+(اسمه|اسمها|بعنوان)\s+/, '').trim() : ''; };
/** Books of the shop's own house («منشورات ضفة», not «ضفاف») never stand on these shelves. */
export const ownHouse = ({ title = '', pub = '' }) => /^(منشورات |دار )?ضفه( |$)|(^| )deffa( |$)/.test(plain(pub)) || /(^| )منشورات ضفه( |$)/.test(plain(title));
