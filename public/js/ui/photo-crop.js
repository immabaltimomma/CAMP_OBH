/* Round photo cropper.

   The crop happens here rather than on the server. A Worker cannot resize an
   image without paying for Cloudflare Images, and more to the point a phone
   photo is several megabytes while the avatar it becomes is 76 pixels wide.
   Cropping first means the upload is about 50KB, which is the difference
   between a photo that lands on resort wifi and one that times out.

   All the geometry is kept in source-image pixels: cx and cy are the point
   of the photo held in the middle of the frame, and scale is how many frame
   pixels one image pixel covers. The preview and the export then run the
   same drawImage call with the same numbers, so what you see is what is
   uploaded rather than two pieces of arithmetic that have to agree.

   Keyboard matters here. Drag is a pointer gesture and pinch needs two of
   them, so on their own they would put this below AA. The zoom slider is a
   real range input, the arrow keys nudge the picture when the frame has
   focus, and the centre button resets it: every action has a path that
   needs neither a mouse nor two fingers. */

import { el } from '../util.js';

const OUT = 512;    // the exported square, in pixels
const FRAME = 240;  // the on-screen frame, in CSS pixels
const NUDGE = 8;    // one arrow key press, in CSS pixels

export function photoCropper() {
  let img = null;         // ImageBitmap, or HTMLImageElement on the fallback
  let objectUrl = null;
  let iw = 0, ih = 0;
  let minScale = 1, scale = 1;
  let cx = 0, cy = 0;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const canvas = el('canvas', {
    class: 'cropper__frame',
    width: String(Math.round(FRAME * dpr)),
    height: String(Math.round(FRAME * dpr)),
    tabindex: '0',
    'aria-label': 'Photo position',
    'aria-describedby': 'cropper-help',
  });
  canvas.style.width = `${FRAME}px`;
  canvas.style.height = `${FRAME}px`;
  const ctx = canvas.getContext('2d');

  const zoom = el('input', {
    type: 'range', id: 'cropper-zoom', min: '100', max: '300', step: '1', value: '100',
  });
  const help = el('p', { id: 'cropper-help', class: 'field__hint', style: 'margin:8px 0 0' },
    'Drag the picture to move it, or select the frame and use the arrow keys. '
    + 'The slider zooms in. Only what shows inside the circle is uploaded.');

  /* ------------------------------------------------------------ geometry */
  const viewSize = () => FRAME / scale;          // how much of the photo shows
  function clamp() {
    const v = viewSize();
    cx = v >= iw ? iw / 2 : Math.min(Math.max(cx, v / 2), iw - v / 2);
    cy = v >= ih ? ih / 2 : Math.min(Math.max(cy, v / 2), ih - v / 2);
  }
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!img) return;
    const v = viewSize();
    ctx.drawImage(img, cx - v / 2, cy - v / 2, v, v, 0, 0, canvas.width, canvas.height);
  }
  function setScale(next) {
    scale = Math.max(minScale, next);
    clamp();
    draw();
  }

  /* -------------------------------------------------------------- moving */
  const pointers = new Map();
  let pinchStart = 0, pinchScale = 1;

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      pinchScale = scale;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev || !img) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const now = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setScale(pinchScale * (now / pinchStart));
      zoom.value = String(Math.round((scale / minScale) * 100));
      return;
    }
    cx -= dx / scale;
    cy -= dy / scale;
    clamp();
    draw();
  });
  const release = (e) => { pointers.delete(e.pointerId); };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener('keydown', (e) => {
    if (!img) return;
    const step = (e.shiftKey ? NUDGE * 4 : NUDGE) / scale;
    const moves = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0],
      ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    cx += move[0];
    cy += move[1];
    clamp();
    draw();
  });

  zoom.addEventListener('input', () => {
    if (!img) return;
    setScale(minScale * (Number(zoom.value) / 100));
  });

  const centre = el('button', {
    type: 'button', class: 'btn btn--small btn--secondary',
    onClick: () => { if (!img) return; zoom.value = '100'; scale = minScale; cx = iw / 2; cy = ih / 2; clamp(); draw(); },
  }, 'Centre the picture');

  const node = el('div', { class: 'cropper', hidden: true },
    el('div', { class: 'cropper__stage' }, canvas),
    el('div', { class: 'field', style: 'margin:10px 0 0' },
      el('label', { for: 'cropper-zoom' }, 'Zoom'), zoom),
    el('div', { class: 'btn-row', style: 'margin-top:8px' }, centre),
    help);

  /* ------------------------------------------------------------- loading */
  async function decode(file) {
    try {
      // from-image keeps the rotation a phone writes into the file. Without
      // it, portrait photos come back on their side: the browser applies it
      // when it shows an <img>, and a canvas does not unless asked.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      objectUrl = URL.createObjectURL(file);
      const el2 = new Image();
      el2.src = objectUrl;
      await el2.decode();
      return el2;
    }
  }

  return {
    node,
    hasImage: () => !!img,

    async load(file) {
      this.clear();
      img = await decode(file);
      iw = img.width || img.naturalWidth;
      ih = img.height || img.naturalHeight;
      minScale = FRAME / Math.min(iw, ih);
      scale = minScale;
      cx = iw / 2;
      cy = ih / 2;
      zoom.value = '100';
      node.hidden = false;
      clamp();
      draw();
    },

    async toBlob() {
      if (!img) return null;
      const out = document.createElement('canvas');
      out.width = OUT;
      out.height = OUT;
      const octx = out.getContext('2d');
      const v = viewSize();
      octx.drawImage(img, cx - v / 2, cy - v / 2, v, v, 0, 0, OUT, OUT);

      // WebP where it exists, JPEG where it does not. A browser that cannot
      // encode WebP quietly hands back a PNG, which the server would accept
      // but which is several times the size for a photograph.
      let blob = await new Promise((r) => out.toBlob(r, 'image/webp', 0.85));
      if (!blob || blob.type !== 'image/webp') {
        blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.85));
      }
      return blob;
    },

    clear() {
      if (img && typeof img.close === 'function') img.close();
      if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
      img = null;
      node.hidden = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
