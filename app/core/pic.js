// A picture made small enough for the database: webp (jpeg where webp cannot be written), at most 60 KB.
import { Refused, LIMIT } from './model.js';
export async function shrink(blob, { side = 900 } = {}) {
  let img; try { img = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { throw new Refused('bad-picture'); }
  let k = Math.min(1, side / Math.max(img.width, img.height));
  for (let i = 0; i < 9; i++) {
    const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k)), c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    c.getContext('2d').drawImage(img, 0, 0, w, h); // drawing again also drops the place and phone data a photo carries
    for (const q of [.82, .7, .55]) {
      const make = type => c.convertToBlob ? c.convertToBlob({ type, quality: q }) : new Promise(r => c.toBlob(r, type, q));
      let b = await make('image/webp'); if (!b || b.type !== 'image/webp') b = await make('image/jpeg');
      if (b.size <= LIMIT.pic) { img.close?.(); return { d: new Uint8Array(await b.arrayBuffer()), w, h }; }
    }
    k *= .75;
  }
  throw new Refused('bad-picture');
}
