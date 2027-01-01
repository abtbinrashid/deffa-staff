// Subjects: what a book is about, and what somebody means who asks for "something about the sea in old Egypt". No book data here.
import { plain } from './norm.js';
import { stem, distance } from './search.js';
/** id | group | Arabic | English | other ways to say it */
const LIST = `
novel|lit|روايات|Novels|رواية,novel,fiction
short|lit|قصص قصيرة|Short stories|قصة قصيرة,مجموعة قصصية,القصص,قصص,short stories
play|lit|مسرح|Plays|مسرحيات,مسرحية,المسرح,theatre,theater,drama,plays
poetry|lit|شعر|Poetry|قصائد,ديوان,دواوين,شعراء,الشعر,poems,poetry
tales|lit|حكايات وأساطير|Folk tales and myths|أسطورة,اساطير,خرافات,حكايات شعبية,فولكلور,myths,folklore,fairy tales
crime|lit|جريمة وإثارة|Crime and thrillers|بوليسي,بوليسية,روايات بوليسية,تشويق,غموض,جرائم,crime,detective,thriller,mystery
horror|lit|رعب|Horror|مرعب,مخيف,الرعب,horror,scary
scifi|lit|خيال علمي وفانتازيا|Science fiction and fantasy|خيال علمي,فانتازيا,خيال,science fiction,sci-fi,fantasy
histfic|lit|روايات تاريخية|Historical fiction|رواية تاريخية,historical novel,historical fiction
love|lit|حب ورومانسية|Love and romance|الحب,رومانسي,رومانسية,غرام,عشق,romance,love
egfic|lit|أدب مصري|Egyptian literature|روايات مصرية,رواية مصرية,كتاب مصريون,egyptian novels
gulffic|lit|أدب الخليج واليمن|Gulf and Yemeni literature|أدب سعودي,روايات سعودية,أدب خليجي,كويتي,عماني,saudi novels,gulf novels
magfic|lit|أدب المغرب العربي|North African literature|أدب مغربي,روايات جزائرية,أدب جزائري,أدب ليبي,أدب تونسي,maghreb novels
levfic|lit|أدب الشام والعراق|Levant and Iraqi literature|أدب عراقي,أدب سوري,أدب لبناني,أدب فلسطيني,iraqi novels,lebanese novels,syrian novels
sudfic|lit|أدب السودان وأفريقيا|Sudanese and African literature|أدب سوداني,أدب أفريقي,روايات سودانية,sudanese novels,african novels
russian|lit|أدب روسي|Russian literature|روايات روسية,الروس,russian novels
latin|lit|أدب إسباني ولاتيني|Spanish and Latin American literature|أمريكا اللاتينية,أدب لاتيني,أدب إسباني,برتغالي,latin american novels,spanish novels
asian|lit|أدب ياباني وآسيوي|Japanese and Asian literature|روايات يابانية,أدب ياباني,أدب كوري,أدب صيني,أدب هندي,japanese novels,korean novels,asian novels
turkish|lit|أدب تركي وإيراني|Turkish and Iranian literature|روايات تركية,أدب تركي,أدب فارسي,أدب إيراني,turkish novels,persian literature
euro|lit|أدب أوروبي|European literature|روايات أوروبية,أدب فرنسي,أدب ألماني,أدب إيطالي,european novels,french novels,german novels
english|lit|أدب إنجليزي وأمريكي|English and American literature|روايات إنجليزية,أدب بريطاني,أدب أمريكي,english novels,american novels
crit|lit|نقد أدبي|Literary criticism|نقد,دراسات أدبية,بلاغة,النقد الأدبي,literary criticism,literature studies
heritage|lit|تراث عربي قديم|Classical Arabic heritage|التراث,كتب التراث,أدب قديم,أدب الجاهلية,كتب قديمة,arabic classics,heritage
writing|lit|القراءة والكتابة والكتب|Reading, writing and books|الكتابة,القراءة,عن الكتب,تأليف,مكتبات,books about books,writing,reading,libraries
essays|lit|مقالات وخواطر|Essays and reflections|مقالة,خواطر,تأملات,essays
letters|lit|رسائل ومراسلات|Letters|مراسلات,رسائل أدبية,letters,correspondence
lang|lit|اللغة والنحو|Language and grammar|نحو,صرف,إملاء,لغة عربية,لسانيات,علم اللغة,grammar,linguistics,arabic language
transl|lit|الترجمة|Translation|ترجمة,المترجمين,translation
manus|lit|المخطوطات والتحقيق|Manuscripts and editing|مخطوطات,تحقيق,manuscripts
bio|life|سير وتراجم|Biographies|سيرة,تراجم,سير ذاتية,سيرة حياة,شخصيات,biography,biographies
memoir|life|مذكرات ويوميات|Memoirs and diaries|مذكرات,يوميات,اعترافات,ذكريات,memoir,diary
travel|life|رحلات وأسفار|Travel|رحلة,سفر,أدب الرحلات,سياحة,travel,journeys
quran|rel|القرآن وعلومه|The Quran|القرآن,تفسير,علوم القرآن,تدبر,quran,koran,tafsir
hadith|rel|الحديث والسيرة النبوية|Hadith and the Prophet's life|السيرة,السيرة النبوية,حديث,الرسول,النبي,الصحابة,hadith,sira,prophet muhammad
fiqh|rel|الفقه وأصوله|Islamic law|فقه,شريعة,أصول الفقه,فتاوى,الشريعة,islamic law,sharia,fiqh
aqida|rel|العقيدة وعلم الكلام|Creed and theology|عقيدة,علم الكلام,توحيد,إيمان,theology,creed
sufi|rel|التصوف|Sufism|صوفية,تصوف,الصوفية,متصوفة,sufism,sufi,mysticism
ithought|rel|الفكر الإسلامي|Islamic thought|فكر إسلامي,تجديد,إصلاح,islamic thought
piety|rel|إيمانيات وعبادة|Faith and worship|إيمانيات,صلاة,دعاء,ذكر,رقائق,prayer,worship,spirituality
relig|rel|الأديان والمسيحية|Religions and Christianity|أديان,مسيحية,تاريخ الأديان,مقارنة الأديان,religion,christianity
atheism|rel|الإلحاد والإيمان|Atheism and belief|إلحاد,ملحد,الملحدين,atheism
phil|phi|فلسفة|Philosophy|فلاسفة,فلسفي,الفلسفة,philosophy
iphil|phi|الفلسفة الإسلامية والعربية|Islamic and Arab philosophy|فلسفة إسلامية,فلسفة عربية,فلاسفة المسلمين,islamic philosophy,arab philosophy
wphil|phi|الفلسفة الغربية|Western philosophy|فلسفة غربية,فلاسفة الغرب,فلسفة أوروبية,يونانية,western philosophy,greek philosophy
logic|phi|المنطق والتفكير|Logic and reasoning|منطق,حجاج,تفكير منطقي,logic,critical thinking
ethics|phi|الأخلاق|Ethics|أخلاق,قيم,ethics,morality
phsci|phi|فلسفة العلم والمعرفة|Philosophy of science and knowledge|نظرية المعرفة,فلسفة العلوم,إبستمولوجيا,epistemology,philosophy of science
politics|soc|السياسة|Politics|سياسة,سياسي,أنظمة,politics,political
democ|soc|الديمقراطية والحريات|Democracy and freedom|ديمقراطية,حرية,ليبرالية,حقوق الإنسان,دستور,مواطنة,democracy,freedom,liberalism,human rights
islamism|soc|الحركات الإسلامية والتطرف|Islamist movements and extremism|إرهاب,تطرف,إسلام سياسي,جماعات إسلامية,terrorism,extremism,political islam
society|soc|علم الاجتماع والمجتمع|Sociology and society|اجتماع,علم اجتماع,مجتمع,sociology,society
anthro|soc|الأنثروبولوجيا والعادات|Anthropology and customs|أنثروبولوجيا,عادات,تقاليد,ثقافة شعبية,أنثروبولوجي,anthropology,customs,traditions
culture|soc|الثقافة والمثقفون|Culture and intellectuals|ثقافة,مثقفين,حضارة,culture,intellectuals
econ|soc|الاقتصاد والرأسمالية|Economics and capitalism|اقتصاد,رأسمالية,economics,capitalism,economy
marx|soc|الماركسية والاشتراكية|Marxism and socialism|ماركسية,اشتراكية,شيوعية,يسار,marxism,socialism,communism
law|soc|القانون والعدالة|Law and justice|قانون,قضاء,عدالة,محاكم,law,justice
media|soc|الإعلام والصحافة|Media and journalism|إعلام,صحافة,صحفيين,أخبار,media,journalism,press
women|soc|المرأة|Women|نساء,نسوية,النسوية,women,feminism
edu|soc|التعليم والتربية|Education|تعليم,مدارس,تدريس,education,teaching,schools
arts|soc|الفنون والسينما والموسيقى|Arts, cinema and music|فن,فنون,سينما,موسيقى,رسم,تصوير,متاحف,art,cinema,film,music,museums
coloni|soc|الاستعمار والاستشراق|Colonialism and orientalism|استعمار,استشراق,مستشرقين,colonialism,orientalism
warv|soc|الحرب والعنف|War and violence|حرب,حروب,عنف,war,violence
migr|soc|الهجرة واللجوء|Migration and refugees|هجرة,لاجئين,لاجئ,مهاجرين,اغتراب,migration,refugees
pal|soc|فلسطين وإسرائيل|Palestine and Israel|فلسطين,القدس,غزة,النكبة,إسرائيل,صهيونية,palestine,israel,gaza,zionism
jews|soc|اليهود واليهودية|Jews and Judaism|يهود,يهودية,jews,judaism
iran|his|إيران والشيعة|Iran and Shiism|إيران,شيعة,فارس,iran,shia
america|his|أمريكا|The United States|الولايات المتحدة,أميركا,america,usa,united states
russia|his|روسيا|Russia|روسيا,بوتين,الاتحاد السوفيتي,russia,putin,soviet
hist|his|التاريخ|History|تاريخ,مؤرخين,تاريخي,history,historical
ihist|his|التاريخ الإسلامي|Islamic history|تاريخ إسلامي,تاريخ المسلمين,خلافة,دولة إسلامية,islamic history,caliphate
egypt|his|مصر: تاريخ ومجتمع|Egypt: history and society|مصر,تاريخ مصر,المصريين,القاهرة,الفراعنة,egypt,cairo,egyptian history
maghreb|his|المغرب العربي|North Africa|المغرب,الجزائر,تونس,المغاربة,morocco,algeria,maghreb
sudan|his|السودان وأفريقيا|Sudan and Africa|السودان,أفريقيا,إفريقيا,sudan,africa
gulf|his|الخليج والسعودية واليمن|The Gulf, Saudi Arabia and Yemen|السعودية,الخليج,اليمن,عمان,الكويت,saudi arabia,gulf,yemen
levant|his|العراق والشام|Iraq and the Levant|العراق,بغداد,سوريا,الشام,لبنان,الأردن,iraq,syria,baghdad,jordan,lebanon
ancient|his|الحضارات القديمة|Ancient civilisations|حضارات قديمة,حضارة,الفراعنة,اليونان,آثار,ancient history,civilisations,archaeology
asia|his|الصين وآسيا|China and Asia|الصين,الهند,اليابان,المغول,آسيا,china,india,japan,asia
andalus|his|الأندلس|Andalusia|أندلس,الأندلسي,إسبانيا الإسلامية,andalusia,al-andalus
ottoman|his|العثمانيون وتركيا|Ottomans and Turkey|عثماني,عثمانيين,تركيا,الدولة العثمانية,ottoman,turkey
europe|his|أوروبا والغرب|Europe and the West|أوروبا,الغرب,بريطانيا,فرنسا,ألمانيا,europe,the west
space|sci|الفيزياء والكون|Physics and the universe|فضاء,كون,فيزياء,فلك,نجوم,physics,space,astronomy,universe
science|sci|العلوم|Science|علم,علوم,علمي,science
ai|sci|الذكاء الاصطناعي والتقنية|AI and technology|ذكاء اصطناعي,ذكاء صناعي,تقنية,تكنولوجيا,إنترنت,كمبيوتر,ai,technology,internet,artificial intelligence
climate|sci|البيئة والمناخ|Environment and climate|مناخ,بيئة,احتباس حراري,climate,environment
health|sci|الصحة والطب|Health and medicine|صحة,طب,مرض,أمراض,جسم,كورونا,health,medicine,illness,covid
brain|sci|الدماغ والذاكرة|Brain and memory|دماغ,ذاكرة,مخ,أعصاب,brain,memory,neuroscience
psych|self|علم النفس|Psychology|نفسي,نفسية,نفس,تحليل نفسي,psychology,psychoanalysis
selfd|self|تطوير الذات|Self-development|تنمية بشرية,تنمية ذاتية,تحفيز,نجاح,عادات,self help,self development,motivation
happy|self|السعادة والقلق|Happiness and anxiety|سعادة,قلق,توتر,اكتئاب,راحة نفسية,حزن,happiness,anxiety,stress
kids|self|تربية الأطفال|Parenting and children|أطفال,طفل,تربية الأبناء,أمومة,آباء,parenting,children,kids
rel8|self|العلاقات|Relationships|علاقة,زواج,صداقة,relationships,marriage
biz|self|المال والأعمال|Money and business|مال,أعمال,إدارة,تجارة,أسهم,استثمار,قيادة,ريادة أعمال,business,money,investing,management,leadership
sleep|self|النوم|Sleep|أرق,نوم,sleep,insomnia
sport|self|الرياضة|Sport|كرة قدم,كرة القدم,رياضي,football,soccer,sport
food|self|الطعام والقهوة|Food and coffee|قهوة,أكل,طبخ,طعام,بن,food,coffee,cooking
picks|us|ترشيحات الموظفين|Staff picks|ترشيح,ترشيحات,ترشيحاتنا,ترشيحاتكم,staff picks,recommended
`.trim().split('\n').map(l => { const [id, group, ar, en, also] = l.split('|'); return { id, group, ar, en, also: also.split(',').filter(Boolean) }; });
export const TOPICS = new Map(LIST.map(t => [t.id, t]));
/** What stands first when nothing is typed: wide subjects a customer asks for. */
export const FIRST = ['novel', 'hist', 'phil', 'psych', 'politics', 'bio', 'poetry', 'selfd', 'quran', 'biz', 'gulf', 'pal'];
export const topicsOf = t => String(t?.tp ?? '').split(',').filter(x => TOPICS.has(x));
const EMPTY = new Set('عن في من علي الي او و كتاب كتب الكتب شي شيء اي كل مع ابي ابغي ابغا اريد احتاج عندكم عندك هل يوجد فيه موضوع مجال قسم حول يتكلم تتكلم يتحدث تتحدث تحكي يحكي عليه عنها عنه اعطني ورني ارني وريني لي لو سمحت الله يخليك about book books on in the a an of for some any something show me give i want need do you have and or with to please from'.split(' '));
const noAl = w => w.replace(/^(وال|بال|كال|فال|لل|ال)(?=..)/, '');
const words = s => plain(s).split(' ').filter(Boolean), skel = w => { const b = noAl(w), c = b.replace(/(يات|ات|يه|يا|ين|ون|ه|ي)$/, ''); return /^[a-z]/.test(b) ? stem(b) : c.length > 2 ? c : b; };
const NAMES = LIST.flatMap(t => [t.ar, t.en, ...t.also].map(n => ({ id: t.id, full: plain(n).split(' ').map(noAl).join(' '), w: words(n).filter(w => !EMPTY.has(w)).map(w => [noAl(w), skel(w)]) }))).filter(n => n.w.length).sort((a, b) => b.w.length - a.w.length);
const like = (a, b) => { if (a[0] === b[0]) return 1; if (a[1] === b[1] && a[1].length > 2) return .92; const n = Math.min(a[0].length, b[0].length); return n > 4 && distance(a[0], b[0], 1) !== Infinity ? .8 : 0; };
/** What was asked -> {ids: subjects that were meant, rest: words that are no subject (a writer, a word of a title)} */
export function understand(q) {
  const W = words(q).filter(w => !EMPTY.has(w) && w !== 'ال').slice(0, 16).map(w => [noAl(w), skel(w)]), used = new Set(), ids = [], sure = [];
  for (const n of NAMES) { if (n.w.length > W.length) continue;
    for (let i = 0; i + n.w.length <= W.length; i++) { let s = 1; for (let j = 0; s && j < n.w.length; j++) s = used.has(i + j) && !sure.some(x => x.i === i && x.n === n.w.length) ? 0 : Math.min(s, like(W[i + j], n.w[j])); if (s < .8) continue;
      if (!ids.includes(n.id)) { const same = sure.find(x => x.i === i && x.n === n.w.length); if (same && same.s > s) continue; if (same && same.s < s) { ids.splice(ids.indexOf(same.id), 1); sure.splice(sure.indexOf(same), 1); } sure.push({ i, n: n.w.length, s, id: n.id }); ids.push(n.id); } for (let j = 0; j < n.w.length; j++) used.add(i + j); } }
  // one word that names several subjects means any of them; different words narrow each other down
  const spans = new Map(); for (const x of sure) { const k = x.i + ':' + x.n; spans.set(k, [...(spans.get(k) ?? []), x.id]); }
  return { groups: [...spans.values()], ids, rest: W.filter((_, i) => !used.has(i)).map(w => w[0]) };
}
/** Marked by the staff as a book to recommend, kept with its subjects. */
export const isPick = t => topicsOf(t).includes('picks');
export const withPick = (t, on) => { const l = String(t?.tp ?? '').split(',').filter(x => x && x !== 'picks'); return (on ? ['picks', ...l] : l).join(','); };
/** Books about what was asked. titles: Map id -> record. -> {ids: subjects, list: title ids, wide: no book had all of it} */
export function about(q, titles) {
  const u = understand(q); if (!u.groups.length) return { ...u, list: [], wide: false };
  const has = [...titles].filter(([, t]) => !t.unclear).map(([id, t]) => [id, new Set(topicsOf(t)), t]), fit = g => has.filter(([, s]) => g.every(a => a.some(x => s.has(x))));
  let hit = fit(u.groups), wide = false; if (!hit.length && u.groups.length > 1) { wide = true; hit = has.filter(([, s]) => u.groups.some(a => a.some(x => s.has(x)))); }
  if (u.rest.length) { const near = hit.filter(([, , t]) => { const k = words(`${t.t} ${t.a}`).map(w => [noAl(w), skel(w)]); return u.rest.every(r => k.some(w => like([r, skel(r)], w))); }); if (near.length) hit = near; else wide = true; }
  return { ...u, list: hit.map(x => x[0]), wide };
}
/** Other books closest to this one: the same rare subjects weigh most, then the same writer. */
export function alike(id, titles, n = 8) {
  const me = titles.get(id), mine = new Set(topicsOf(me).filter(x => x !== 'picks')), count = new Map(); if (!me || !mine.size) return []; for (const t of titles.values()) for (const x of topicsOf(t)) count.set(x, (count.get(x) ?? 0) + 1);
  const out = []; for (const [k, t] of titles) { if (k === id || t.unclear) continue; let s = 0, m = 0; for (const x of topicsOf(t)) { const w = 1 / Math.log(3 + count.get(x)); if (mine.has(x)) s += w; m += w; } if (!s) continue; s = s / Math.sqrt(m) + (t.a && plain(t.a) === plain(me.a) ? .25 : 0); out.push([s, k]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
}
