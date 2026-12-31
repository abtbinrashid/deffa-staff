// A page of stickers: in-shop barcode, title, price. Prints on ordinary A4 label sheets (24 a page, 70 x 37 mm).
import { svg } from './codes.js';
const h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** list: [{t, a, code, isbn, price, n?}] -> a complete printable HTML page, no scripts in it */
export function labelPage(list, { cols = 3, rows = 8, skip = 0, copies = 1, currency = 'ر.س', useIsbn = false } = {}) {
  const one = x => `<div class="l"><p>${h(x.t)}</p>${svg(useIsbn && x.isbn ? x.isbn : x.code, { height: 34 })}${x.price ? `<b>${h(x.price)} ${h(currency)}</b>` : ''}</div>`;
  const cells = [...Array(skip).fill('<div class="l"></div>'), ...list.filter(x => x.code).flatMap(x => Array(Math.max(1, Math.min(200, x.n ?? copies))).fill(one(x)))], per = cols * rows, pages = [];
  for (let i = 0; i < cells.length; i += per) pages.push(`<section>${cells.slice(i, i + per).join('')}</section>`);
  return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>ملصقات</title><style>@page{size:A4;margin:0}*{box-sizing:border-box;margin:0}body{font:9pt/1.25 "Noto Sans Arabic",Tahoma,sans-serif;color:#000;background:#fff}section{width:210mm;height:297mm;display:grid;grid-template:repeat(${rows},1fr)/repeat(${cols},1fr);break-after:page}section:last-child{break-after:auto}.l{padding:2mm 4mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.8mm;overflow:hidden;text-align:center}.l p{max-height:2.5em;overflow:hidden}.l svg{height:17mm;width:auto;max-width:100%}.l b{font-size:10pt}</style>${pages.join('')}</html>`;
}
