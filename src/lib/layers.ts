import type { HeadRegion, PersonMask } from '../types';

/**
 * Layer separation for the headbob rig.
 *
 *   person mask (AI segmentation)  ──►  head layer   = person ∩ above neck line ∩ head zone
 *                                   ──►  body layer   = person − head layer (+ overlap band)
 *   image − person (inpainted)      ──►  background   = clean plate filled behind the subject
 *
 * The background plate is filled with a pull-push (pyramid) inpainting so that whatever the head
 * and body uncover while moving is plausible background, never a duplicate of the subject.
 */
export interface LayerPlates {
  /** RGBA: R = person confidence, G = dilated "hole" mask used for the background fill. */
  mask: { width: number; height: number; data: Uint8Array };
  fill: HTMLCanvasElement; // background with the person removed
  blur: HTMLCanvasElement; // blurred version of `fill` for depth-of-field
}

const cache = new WeakMap<PersonMask, WeakMap<HTMLCanvasElement, LayerPlates>>();

export function getLayers(image: HTMLCanvasElement, mask: PersonMask): LayerPlates {
  let byImg = cache.get(mask);
  if (!byImg) cache.set(mask, (byImg = new WeakMap()));
  let plates = byImg.get(image);
  if (!plates) byImg.set(image, (plates = buildLayers(image, mask)));
  return plates;
}

/** Separable max filter (dilation) then box blur on a single-channel map. */
function dilateBlur(src: Float32Array, w: number, h: number, rDil: number, rBlur: number) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = -rDil; k <= rDil; k++) m = Math.max(m, src[y * w + Math.min(w - 1, Math.max(0, x + k))]);
      tmp[y * w + x] = m;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = -rDil; k <= rDil; k++) m = Math.max(m, tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x]);
      out[y * w + x] = m;
    }
  return boxBlur(out, w, h, rBlur);
}

function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  if (r <= 0) return src;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[y * w + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / n;
      acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / n;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

function sampleBilinear(m: Float32Array, mw: number, mh: number, u: number, v: number) {
  const x = Math.min(mw - 1, Math.max(0, u * mw - 0.5));
  const y = Math.min(mh - 1, Math.max(0, v * mh - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(mw - 1, x0 + 1), y1 = Math.min(mh - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  return (m[y0 * mw + x0] * (1 - fx) + m[y0 * mw + x1] * fx) * (1 - fy) + (m[y1 * mw + x0] * (1 - fx) + m[y1 * mw + x1] * fx) * fy;
}

/** Pull-push inpainting: fills pixels with weight 0 from the surrounding known pixels. */
function pullPush(rgb: Float32Array, wgt: Float32Array, w: number, h: number) {
  type Level = { w: number; h: number; c: Float32Array; a: Float32Array };
  const levels: Level[] = [{ w, h, c: new Float32Array(w * h * 3), a: new Float32Array(w * h) }];
  for (let i = 0; i < w * h; i++) {
    const a = wgt[i];
    levels[0].a[i] = a;
    levels[0].c[i * 3] = rgb[i * 3] * a;
    levels[0].c[i * 3 + 1] = rgb[i * 3 + 1] * a;
    levels[0].c[i * 3 + 2] = rgb[i * 3 + 2] * a;
  }
  // pull (downsample, summing premultiplied colour and weight)
  while (levels[levels.length - 1].w > 1 || levels[levels.length - 1].h > 1) {
    const f = levels[levels.length - 1];
    const cw = Math.max(1, Math.ceil(f.w / 2)), ch = Math.max(1, Math.ceil(f.h / 2));
    const c = new Float32Array(cw * ch * 3), a = new Float32Array(cw * ch);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const fi = y * f.w + x, ci = (y >> 1) * cw + (x >> 1);
        a[ci] += f.a[fi];
        c[ci * 3] += f.c[fi * 3];
        c[ci * 3 + 1] += f.c[fi * 3 + 1];
        c[ci * 3 + 2] += f.c[fi * 3 + 2];
      }
    // normalise so weights stay in 0..1 while colour stays premultiplied
    for (let i = 0; i < cw * ch; i++) {
      const k = a[i] > 1 ? 1 / a[i] : 1;
      a[i] *= k;
      c[i * 3] *= k; c[i * 3 + 1] *= k; c[i * 3 + 2] *= k;
    }
    levels.push({ w: cw, h: ch, c, a });
  }
  // push (upsample coarse result into holes)
  let res = new Float32Array(3);
  {
    const top = levels[levels.length - 1];
    const a = top.a[0] || 1e-6;
    res = new Float32Array([top.c[0] / a, top.c[1] / a, top.c[2] / a]);
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const f = levels[l], cw = levels[l + 1].w, ch = levels[l + 1].h;
    const out = new Float32Array(f.w * f.h * 3);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        // bilinear sample of coarse result
        const cx = Math.min(cw - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
        const cy = Math.min(ch - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
        const x0 = Math.floor(cx), y0 = Math.floor(cy), x1 = Math.min(cw - 1, x0 + 1), y1 = Math.min(ch - 1, y0 + 1);
        const fx = cx - x0, fy = cy - y0;
        const i = y * f.w + x;
        const a = Math.min(1, f.a[i]);
        for (let k = 0; k < 3; k++) {
          const up =
            (res[(y0 * cw + x0) * 3 + k] * (1 - fx) + res[(y0 * cw + x1) * 3 + k] * fx) * (1 - fy) +
            (res[(y1 * cw + x0) * 3 + k] * (1 - fx) + res[(y1 * cw + x1) * 3 + k] * fx) * fy;
          const known = f.a[i] > 1e-6 ? f.c[i * 3 + k] / f.a[i] : 0;
          out[i * 3 + k] = known * a + up * (1 - a);
        }
      }
    res = out;
  }
  return res;
}

export function buildLayers(image: HTMLCanvasElement, mask: PersonMask): LayerPlates {
  const mw = mask.width, mh = mask.height;
  const person = new Float32Array(mw * mh);
  // binarise first so low-confidence areas (bright windows, sky) don't count as subject
  for (let i = 0; i < mw * mh; i++) {
    const m = mask.data[i] / 255;
    const t = Math.min(1, Math.max(0, (m - 0.35) / 0.25));
    person[i] = t * t * (3 - 2 * t);
  }
  const r = Math.max(2, Math.round(Math.min(mw, mh) * 0.018));
  const hole = dilateBlur(person, mw, mh, r, Math.max(1, r >> 1));

  const rgba = new Uint8Array(mw * mh * 4);
  for (let i = 0; i < mw * mh; i++) {
    rgba[i * 4] = mask.data[i];
    rgba[i * 4 + 1] = Math.round(Math.min(1, hole[i]) * 255);
    rgba[i * 4 + 3] = 255;
  }

  // background plate at reduced resolution (it is only seen behind moving layers)
  const W = Math.min(512, image.width);
  const H = Math.max(1, Math.round((image.height / image.width) * W));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H);
  const rgb = new Float32Array(W * H * 3);
  const wgt = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const hv = sampleBilinear(hole, mw, mh, (x + 0.5) / W, (y + 0.5) / H);
      wgt[i] = hv > 0.08 ? 0 : 1;
      rgb[i * 3] = img.data[i * 4];
      rgb[i * 3 + 1] = img.data[i * 4 + 1];
      rgb[i * 3 + 2] = img.data[i * 4 + 2];
    }
  const filled = pullPush(rgb, wgt, W, H);
  for (let i = 0; i < W * H; i++) {
    img.data[i * 4] = filled[i * 3];
    img.data[i * 4 + 1] = filled[i * 3 + 1];
    img.data[i * 4 + 2] = filled[i * 3 + 2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // depth-of-field plate: downscale / upscale twice (Safari-safe blur)
  const blur = document.createElement('canvas');
  blur.width = W;
  blur.height = H;
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(W / 10));
  small.height = Math.max(1, Math.round(H / 10));
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(c, 0, 0, small.width, small.height);
  const bctx = blur.getContext('2d')!;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(small, 0, 0, W, H);
  sctx.drawImage(blur, 0, 0, small.width, small.height);
  bctx.drawImage(small, 0, 0, W, H);

  return { mask: { width: mw, height: mh, data: rgba }, fill: c, blur };
}

/** Neck cut position in head-radius units below the head centre (shared with the shader). */
export const neckFactor = (neckLine: number) => 0.35 + (neckLine / 100) * 0.6;
export const overlapFactor = (overlap: number) => (overlap / 100) * 0.35;

/** Small cut-out previews of the three layers for the Layers panel. */
export function layerThumbs(image: HTMLCanvasElement, mask: PersonMask, head: HeadRegion, neckLine: number, overlap: number, size = 150) {
  const plates = getLayers(image, mask);
  const W = size;
  const H = Math.round((image.height / image.width) * W);
  const base = document.createElement('canvas');
  base.width = W;
  base.height = H;
  const bctx = base.getContext('2d', { willReadFrequently: true })!;
  bctx.drawImage(image, 0, 0, W, H);
  const px = bctx.getImageData(0, 0, W, H);
  const aspect = image.width / image.height;
  const cutY = head.cy + head.ry * neckFactor(neckLine);
  const bodyCut = cutY - head.ry * overlapFactor(overlap);
  const sm = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const make = (alphaAt: (u: number, v: number, m: number) => number) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const out = new ImageData(W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W, v = (y + 0.5) / H;
        const mx = Math.min(mask.width - 1, Math.floor(u * mask.width));
        const my = Math.min(mask.height - 1, Math.floor(v * mask.height));
        const m = mask.data[my * mask.width + mx] / 255;
        const i = (y * W + x) * 4;
        out.data[i] = px.data[i];
        out.data[i + 1] = px.data[i + 1];
        out.data[i + 2] = px.data[i + 2];
        out.data[i + 3] = Math.round(alphaAt(u, v, m) * 255);
      }
    c.getContext('2d')!.putImageData(out, 0, 0);
    return c.toDataURL('image/png');
  };
  const zone = (u: number, v: number) => {
    const dx = ((u - head.cx) * aspect) / (head.rx * aspect * 1.7);
    const dy = (v - head.cy) / (head.ry * 1.6);
    return 1 - sm(0.85, 1, Math.hypot(dx, dy));
  };
  const headUrl = make((u, v, m) => sm(0.35, 0.65, m) * (1 - sm(cutY - head.ry * 0.14, cutY + head.ry * 0.1, v)) * zone(u, v));
  const bodyUrl = make((u, v, m) => sm(0.35, 0.65, m) * (1 - (1 - sm(bodyCut - head.ry * 0.04, bodyCut + head.ry * 0.04, v)) * zone(u, v)));
  const bg = document.createElement('canvas');
  bg.width = W;
  bg.height = H;
  bg.getContext('2d')!.drawImage(plates.fill, 0, 0, W, H);
  return { head: headUrl, body: bodyUrl, bg: bg.toDataURL('image/jpeg', 0.8), aspect: W / H };
}
