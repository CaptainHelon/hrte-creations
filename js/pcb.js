/* ══════════════════════════════════════════════
   pcb.js — PCB prototyping: upload, black & white
   preview, board size and price
   ══════════════════════════════════════════════ */

/* PRICE of one single-sided board. Customers only see the final price.
   Boards up to flatUpToCm2 cost flatPrice. Bigger boards cost
   ratePerCm2 for the whole board. boardFee is added to every board. */
const PCB_PRICING = { flatPrice: 550, flatUpToCm2: 100, ratePerCm2: 5.5, boardFee: 100 };

const PCB_MIN_CM = 5;    /* smaller circuits are made on a 5 × 5 cm board */
const PCB_MAX_CM = 28;   /* longest side we can make */
const PCB_PRODUCT_ID = 13;   /* "PCB Prototype" in products.js */

function pcbPrice(widthCm, heightCm) {
  const area = Math.max(widthCm, PCB_MIN_CM) * Math.max(heightCm, PCB_MIN_CM);
  const etching = area <= PCB_PRICING.flatUpToCm2
    ? PCB_PRICING.flatPrice
    : area * PCB_PRICING.ratePerCm2;
  return Math.round(etching + PCB_PRICING.boardFee);
}


/* ── CURRENT BOARD ──
   files    what the customer uploaded
   source   opened file: { views, view, sizeKnown, canTrim, render() }
   art      black & white picture of the board, before mirroring
   mmPerPx  real size of one pixel of art, or null when the file does not say */
let pcb = null;
let pcbJob = 0;   /* goes up with every upload, so a slow older file is ignored */

const pcbEl = id => document.getElementById('pcb-' + id);

class PcbFileError extends Error {}


/* ══ OPENING FILES ══════════════════════════════ */

const MAX_PIXELS = 4000;       /* longest side of the picture we work with */
const PX_PER_MM  = 600 / 25.4; /* 600 dpi for design files */

const IMAGE_FILE  = /\.(png|jpe?g|webp|bmp|gif|avif|heic|heif|tiff?)$/i;
const DESIGN_FILE = /\.(kicad_pcb|kicad_pro|kicad_sch|pcbdoc|prjpcb|schdoc|brd|sch|pdsprj|pcb|json|epro|eprj|fzz|dxf|dwg|lay6?|step|stp)$/i;

function newCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width  = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

function loadSvg(svgText) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => reject(new PcbFileError('We could not open this drawing. Please try a PDF, PNG or Gerber ZIP.'));
    img.src = url;
  });
}

async function openPcbFiles(files) {
  const first = files[0];
  const head  = new TextDecoder('latin1').decode(await first.slice(0, 1024).arrayBuffer());

  if (head.startsWith('PK')) {
    if (DESIGN_FILE.test(first.name)) throw designFileError();
    return openGerbers(await unzip(first));
  }
  if (head.includes('%PDF-'))                              return openPdf(first);
  if (/\.svg$/i.test(first.name) || /<svg[\s>]/i.test(head)) return openSvg(await first.text());
  if (first.type.startsWith('image/') || IMAGE_FILE.test(first.name)) return openImage(first);
  if (DESIGN_FILE.test(first.name) && !isGerber(head))     throw designFileError();

  const texts = await Promise.all(files.map(async f => ({ name: f.name, text: await f.text() })));
  return openGerbers(texts);
}

function designFileError() {
  return new PcbFileError('This is a project file that only your PCB software can open. In your software, export the board as Gerber (ZIP), PDF or SVG, then upload that file here.');
}

async function unzip(file) {
  const { unzipSync } = await import('./vendor/gerber-tools.js');
  const decoder = new TextDecoder('latin1');
  try {
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: f => !f.name.endsWith('/') && !f.name.includes('__MACOSX') && f.originalSize < 30e6,
    });
    return Object.entries(entries)
      .map(([path, bytes]) => ({ name: path.split('/').pop(), text: decoder.decode(bytes) }));
  } catch {
    throw new PcbFileError('We could not open this ZIP file. Please make it again and upload it.');
  }
}


/* ── GERBER ── */
function isGerber(text) { return /%FS[LTD]?[AI]|%MO(MM|IN)\*|%ADD\d+/.test(text); }
function isDrill(text)  { return /^M48/m.test(text.slice(0, 2000)); }

/* Newer Gerber files name their own layer, older ones only have the file name */
function gerberLayer(file, guess) {
  const own = file.text.match(/TF\.FileFunction,(\w+)(?:,L\d+,(Top|Bot))?/i);
  if (own) {
    if (/^copper$/i.test(own[1]))  return { type: 'copper', side: own[2] ? (/top/i.test(own[2]) ? 'top' : 'bottom') : 'inner' };
    if (/^profile$/i.test(own[1])) return { type: 'outline' };
    return { type: 'other' };
  }
  return { type: guess?.type || null, side: guess?.side };
}

function convertGerber(tools, file, id, color) {
  return new Promise((resolve, reject) => {
    const layer = tools.gerberToSvg(file.text, { id, attributes: { color } }, (error, svg) => {
      if (error) return reject(error);
      const toMm = (layer.units === 'in' ? 25.4 : 1) / 1000;
      const [x, y, w, h] = layer.viewBox.map(n => n * toMm);
      resolve({ svg, x, y, w, h, toMm });
    });
  });
}

async function openGerbers(files) {
  const tools   = await import('./vendor/gerber-tools.js');
  const gerbers = files.filter(f => isGerber(f.text));
  const drills  = files.filter(f => !isGerber(f.text) && isDrill(f.text));
  if (gerbers.length === 0) {
    throw new PcbFileError('We could not find a board in this file. Please upload a Gerber ZIP, PDF, SVG or picture of your PCB.');
  }

  const guesses = tools.identify(gerbers.map(f => f.name));
  gerbers.forEach(f => Object.assign(f, gerberLayer(f, guesses[f.name])));

  let copper = gerbers.filter(f => f.type === 'copper' && f.side !== 'inner');
  if (copper.length === 0) copper = gerbers.filter(f => !f.type);
  if (copper.length === 0) {
    throw new PcbFileError('We could not find the copper layer. Please export the Gerber files again with the top or bottom copper layer.');
  }

  const convert = (file, id, color) => convertGerber(tools, file, id, color).catch(() => null);
  const layers  = [];
  for (const [n, file] of copper.entries()) {
    const art = await convert(file, `pcb-copper-${n}`, '#000');
    if (art && art.w > 0 && art.h > 0) layers.push({ ...art, side: file.side });
  }
  if (layers.length === 0) {
    throw new PcbFileError('The copper layer in this file is empty or damaged. Please export it again.');
  }
  layers.sort((a, b) => (b.side === 'bottom') - (a.side === 'bottom'));

  let outline = null;
  const outlineFile = gerbers.find(f => f.type === 'outline');
  if (outlineFile) outline = await convert(outlineFile, 'pcb-outline', '#000');
  if (outline && !(outline.w > 1 && outline.h > 1)) outline = null;

  const holes = [];
  for (const [n, file] of drills.entries()) {
    const art = await convert(file, `pcb-drill-${n}`, '#fff');
    if (art && art.w > 0) holes.push(art);
  }

  const names = { bottom: 'Bottom copper', top: 'Top copper' };
  return {
    kind: 'gerber',
    sizeKnown: true,
    canTrim: false,
    views: layers.map((l, n) => names[l.side] || `Layer ${n + 1}`),
    viewQuestion: 'Your file has copper on two sides. We make single-sided boards. Which side should we make?',
    /* Gerber files show the bottom as if looking through the board */
    mirrored: view => layers[view].side === 'bottom',

    async render(view) {
      const layer = layers[view];
      const box   = outline ? withoutLineWidth(outline) : layer;
      const scale = Math.min(PX_PER_MM, MAX_PIXELS / Math.max(box.w, box.h));
      const { canvas, ctx } = newCanvas(box.w * scale, box.h * scale);

      for (const part of [layer, ...holes, outline].filter(Boolean)) {
        const width  = part.w * scale, height = part.h * scale;
        const sized  = part.svg.replace(/<svg[^>]*>/, tag => tag
          .replace(/\swidth="[^"]*"/, ` width="${width}"`)
          .replace(/\sheight="[^"]*"/, ` height="${height}"`));
        const img = await loadSvg(sized);
        ctx.drawImage(img, (part.x - box.x) * scale, (box.y + box.h - part.y - part.h) * scale, width, height);
        URL.revokeObjectURL(img.src);
      }
      return { canvas, mmPerPx: 1 / scale };
    },
  };
}

/* The board edge is the middle of the outline's line, not its outer side */
function withoutLineWidth(outline) {
  const widths = [...outline.svg.matchAll(/stroke-width="([\d.]+)"/g)].map(m => +m[1]).filter(n => n > 0);
  const line   = widths.length ? Math.min(...widths) * outline.toMm : 0;
  if (line > 2) return outline;
  return { x: outline.x + line / 2, y: outline.y + line / 2, w: outline.w - line, h: outline.h - line };
}


/* ── PDF ── */
async function openPdf(file) {
  const pdfjs = await import('./vendor/pdf.min.js');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('js/vendor/pdf.worker.min.js', document.baseURI).href;

  let doc;
  try {
    doc = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  } catch (error) {
    throw new PcbFileError(error?.name === 'PasswordException'
      ? 'This PDF has a password. Please upload one without a password.'
      : 'We could not open this PDF. Please export it again.');
  }

  const draw = async (page, dpi, box) => {
    const viewport = page.getViewport({ scale: dpi / 72 * page.userUnit });
    const area = box || { x: 0, y: 0, w: viewport.width, h: viewport.height };
    const { canvas, ctx } = newCanvas(area.w, area.h);
    await page.render({ canvasContext: ctx, viewport, transform: [1, 0, 0, 1, -area.x, -area.y] }).promise;
    return canvas;
  };

  return {
    kind: 'pdf',
    sizeKnown: true,
    canTrim: true,
    views: Array.from({ length: Math.min(doc.numPages, 20) }, (_, n) => `Page ${n + 1}`),
    viewQuestion: 'Your PDF has more than one page. Which page is the copper side?',

    /* A board is often a small drawing on an A4 page. Find it at a low
       resolution first, then draw only that part sharply. */
    async render(view, trim) {
      const page = await doc.getPage(view + 1);
      const full = page.getViewport({ scale: page.userUnit });
      const lowDpi = Math.min(100, 2000 * 72 / Math.max(full.width, full.height));
      let box = { x: 0, y: 0, w: full.width * lowDpi / 72, h: full.height * lowDpi / 72 };
      if (trim) {
        const ink = inkBox(toBlackAndWhite(await draw(page, lowDpi)));
        if (ink) box = { x: Math.max(0, ink.x - 3), y: Math.max(0, ink.y - 3), w: ink.w + 6, h: ink.h + 6 };
      }
      const dpi = Math.min(600, lowDpi * MAX_PIXELS / Math.max(box.w, box.h));
      const k   = dpi / lowDpi;
      const canvas = await draw(page, dpi, { x: box.x * k, y: box.y * k, w: box.w * k, h: box.h * k });
      return { canvas, mmPerPx: 25.4 / dpi };
    },
  };
}


/* ── SVG ── */
const MM_PER_UNIT = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6 };

async function openSvg(text) {
  const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (svg.nodeName.toLowerCase() !== 'svg') {
    throw new PcbFileError('We could not open this drawing. Please export it again.');
  }
  const length = name => {
    const m = (svg.getAttribute(name) || '').trim().match(/^([\d.]+(?:e[+-]?\d+)?)\s*([a-z]*)$/i);
    return m && +m[1] > 0 ? { value: +m[1], unit: m[2].toLowerCase() } : null;
  };
  const view   = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const width  = length('width'), height = length('height');
  const w      = view[2] || width?.value, h = view[3] || height?.value;
  if (!(w > 0 && h > 0)) throw new PcbFileError('This drawing does not have a size. Please export it again, or upload a PDF.');

  const widthMm = width && MM_PER_UNIT[width.unit] ? width.value * MM_PER_UNIT[width.unit] : null;
  if (!svg.hasAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

  const scale = Math.min(MAX_PIXELS / Math.max(w, h), widthMm ? widthMm * PX_PER_MM / w : Infinity);
  svg.setAttribute('width',  w * scale);
  svg.setAttribute('height', h * scale);
  const img = await loadSvg(new XMLSerializer().serializeToString(svg));

  return {
    kind: 'svg',
    sizeKnown: widthMm !== null,
    canTrim: true,
    views: ['Drawing'],
    async render() {
      const { canvas, ctx } = newCanvas(w * scale, h * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { canvas, mmPerPx: widthMm ? widthMm / canvas.width : null };
    },
  };
}


/* ── PICTURES ── */
async function openImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PcbFileError('Your browser cannot open this kind of picture. Please save it as PNG or JPG and upload it again.');
  }
  const dpi   = imageDpi(new DataView(await file.arrayBuffer()));
  const scale = Math.min(1, MAX_PIXELS / Math.max(bitmap.width, bitmap.height));

  return {
    kind: 'image',
    sizeKnown: dpi !== null,
    canTrim: true,
    views: ['Picture'],
    async render() {
      const { canvas, ctx } = newCanvas(bitmap.width * scale, bitmap.height * scale);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return { canvas, mmPerPx: dpi ? 25.4 / dpi / scale : null };
    },
  };
}

/* Resolution saved inside a PNG, JPG or BMP. Values under 200 are only
   screen or camera defaults (72, 96, 144…), so they say nothing about
   the real size and the customer is asked instead. */
function imageDpi(data) {
  let dpi = null;
  const size = data.byteLength;
  if (size < 60) return null;

  if (data.getUint32(0) === 0x89504e47) {                          /* PNG */
    for (let at = 8; at + 21 <= size; at += 12 + data.getUint32(at)) {
      const type = data.getUint32(at + 4);
      if (type === 0x70485973 && data.getUint8(at + 16) === 1) dpi = data.getUint32(at + 8) * 0.0254;
      if (type === 0x49444154) break;
    }
  } else if (data.getUint32(0) === 0xffd8ffe0 && data.getUint32(6) === 0x4a464946) {  /* JPG */
    const unit = data.getUint8(13), value = data.getUint16(14);
    if (unit === 1) dpi = value;
    if (unit === 2) dpi = value * 2.54;
  } else if (data.getUint16(0) === 0x424d) {                       /* BMP */
    dpi = data.getInt32(38, true) * 0.0254;
  }
  return dpi >= 200 && dpi <= 5000 ? dpi : null;
}


/* ══ BLACK & WHITE ══════════════════════════════ */

/* Everything that differs clearly from the background becomes black.
   Unless given, the background is the most common colour near the edges.
   It looks at a few rings, so a thin line around the board does not count. */
function toBlackAndWhite(canvas, background) {
  const { width, height } = canvas;
  const ctx   = canvas.getContext('2d', { willReadFrequently: true });
  const image = ctx.getImageData(0, 0, width, height);
  const px    = image.data;

  const counts = new Map();
  const look   = (x, y) => {
    const i   = (y * width + x) * 4;
    const key = (px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | px[i + 2] >> 3;
    const c   = counts.get(key) || { n: 0, i };
    c.n++;
    counts.set(key, c);
  };
  for (const part of [0, 0.015, 0.03, 0.045]) {
    const inset = Math.floor(Math.min(width, height) * part);
    for (let x = inset; x < width - inset; x++)  { look(x, inset); look(x, height - 1 - inset); }
    for (let y = inset; y < height - inset; y++) { look(inset, y); look(width - 1 - inset, y); }
  }
  const { i: b } = [...counts.values()].reduce((a, c) => c.n > a.n ? c : a);
  const [br, bg, bb] = background || [px[b], px[b + 1], px[b + 2]];

  const distance  = new Uint8Array(width * height);
  const histogram = new Array(256).fill(0);
  for (let i = 0, p = 0; p < distance.length; i += 4, p++) {
    const d = Math.max(Math.abs(px[i] - br), Math.abs(px[i + 1] - bg), Math.abs(px[i + 2] - bb));
    distance[p] = d;
    histogram[d]++;
  }

  const limit = Math.max(24, splitPoint(histogram, distance.length));
  for (let i = 0, p = 0; p < distance.length; i += 4, p++) {
    px[i] = px[i + 1] = px[i + 2] = distance[p] > limit ? 0 : 255;
    px[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/* Otsu's method: the value that best separates two groups */
function splitPoint(histogram, total) {
  const sum = histogram.reduce((s, n, v) => s + n * v, 0);
  let below = 0, sumBelow = 0, best = -1, first = 0, last = 0;
  for (let v = 0; v < 255; v++) {
    below    += histogram[v];
    sumBelow += histogram[v] * v;
    if (below === 0 || below === total) continue;
    const gap   = sumBelow / below - (sum - sumBelow) / (total - below);
    const score = below * (total - below) * gap * gap;
    if (score > best * 1.000001) { best = score; first = v; }
    if (score >= best * 0.999999) last = v;
  }
  return (first + last) / 2;
}

/* Area that has black in it. Single stray dots are ignored. */
function inkBox(canvas) {
  const { width, height } = canvas;
  const px   = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  const rows = new Uint32Array(height), cols = new Uint32Array(width);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      if (px[i] === 0) { rows[y]++; cols[x]++; }
    }
  }
  const hasInk = n => n > 1;
  const top = rows.findIndex(hasInk), left = cols.findIndex(hasInk);
  if (top < 0 || left < 0) return null;
  const bottom = rows.findLastIndex(hasInk), right = cols.findLastIndex(hasInk);
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

function invert(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.globalCompositeOperation = 'difference';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
}

function crop(canvas, box) {
  const cut = newCanvas(box.w, box.h);
  cut.ctx.drawImage(canvas, -box.x, -box.y);
  return cut.canvas;
}


/* ══ THE PAGE ═══════════════════════════════════ */

async function choosePcbFiles(fileList) {
  const files = [...fileList];
  if (files.length === 0) return;

  const job = ++pcbJob;
  showPcbError('');
  pcbEl('drop').classList.add('busy');
  pcbEl('drop-title').textContent = 'Opening your board…';

  try {
    if (files.reduce((sum, f) => sum + f.size, 0) > 40e6) {
      throw new PcbFileError('This file is too big. Please upload a file under 40 MB.');
    }
    const source = await openPcbFiles(files);
    const next   = { files, source, view: 0, trim: source.canTrim, inverted: false };
    next.mirrored = source.mirrored ? source.mirrored(0) : false;
    await drawBoard(next);
    if (job !== pcbJob) return;
    pcb = next;
    pcbEl('qty').value = 1;
    showBoard();
    document.getElementById('pcb-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    if (job !== pcbJob) return;
    if (!(error instanceof PcbFileError)) console.error(error);
    showPcbError(error instanceof PcbFileError ? error.message
      : 'We could not open this file. Please try a Gerber ZIP, PDF, SVG or PNG, or send it to us on WhatsApp.');
  } finally {
    if (job === pcbJob) {
      pcbEl('drop').classList.remove('busy');
      pcbEl('drop-title').textContent = 'Upload your PCB design';
      pcbEl('file').value = '';
    }
  }
}

function showPcbError(message) {
  pcbEl('error').textContent = message;
  pcbEl('error').hidden = !message;
}

/* Makes board.art and, when the file knows it, board.mmPerPx */
async function drawBoard(board) {
  const { canvas, mmPerPx } = await board.source.render(board.view, board.trim);
  toBlackAndWhite(canvas, board.source.kind === 'gerber' ? [255, 255, 255] : null);
  if (board.inverted) invert(canvas);

  const ink = inkBox(canvas);
  if (!ink) throw new PcbFileError('This file looks empty. Please check it and upload it again.');
  board.art = board.trim ? crop(canvas, ink) : canvas;
  /* resize keeps a width the customer typed when they change the view */
  board.fileScale = mmPerPx || 1;
  board.mmPerPx   = board.resize ? board.fileScale * board.resize : mmPerPx;
}

async function redrawBoard(change) {
  const board = pcb;
  const next  = { ...board, ...change };
  try {
    await drawBoard(next);
    if (pcb !== board) return;
    pcb = next;
    showPcbError('');
  } catch (error) {
    if (!(error instanceof PcbFileError)) console.error(error);
    showPcbError(error instanceof PcbFileError ? error.message : 'We could not show this part of the file.');
  }
  showBoard();
}

function removeBoard() {
  pcbJob++;
  pcb = null;
  showPcbError('');
  pcbEl('result').hidden = true;
  pcbEl('drop').hidden   = false;
  pcbEl('intro').hidden  = false;
}


/* ── SIZE AND PRICE ── */
/* A drawn edge line adds a hair to the size, so 100.1 mm counts as 100 mm */
function cm(mm) {
  const whole = Math.round(mm);
  return +((Math.abs(mm - whole) <= 0.2 ? whole : mm) / 10).toFixed(2);
}

/* Size of the board we make, in cm, or null when it is not known yet */
function boardSize() {
  if (!pcb.mmPerPx) return null;
  const w = cm(pcb.art.width * pcb.mmPerPx), h = cm(pcb.art.height * pcb.mmPerPx);
  return { w, h, madeW: Math.max(w, PCB_MIN_CM), madeH: Math.max(h, PCB_MIN_CM) };
}

function setBoardWidth(text) {
  const width = parseFloat(text.replace(',', '.'));
  pcb.mmPerPx = width > 0 ? width * 10 / pcb.art.width : null;
  pcb.resize  = pcb.mmPerPx ? pcb.mmPerPx / pcb.fileScale : null;
  showSizeAndPrice();
}

function boardQty() {
  return Math.min(999, Math.max(1, parseInt(pcbEl('qty').value, 10) || 1));
}

function stepQty(change) {
  pcbEl('qty').value = Math.min(999, Math.max(1, boardQty() + change));
  showSizeAndPrice();
}

/* Everything that depends on the uploaded file */
function showBoard() {
  const { source } = pcb;
  pcbEl('drop').hidden   = true;
  pcbEl('intro').hidden  = true;
  pcbEl('result').hidden = false;
  pcbEl('filename').textContent = pcb.files.length > 1 ? `${pcb.files.length} files` : pcb.files[0].name;

  const canvas = pcbEl('canvas');
  paintBoard(canvas, Math.min(1, 1400 / Math.max(pcb.art.width, pcb.art.height)));

  pcbEl('view-row').hidden = source.views.length < 2;
  pcbEl('view-question').textContent = source.viewQuestion || '';
  pcbEl('view').innerHTML = '';
  source.views.forEach((name, n) => pcbEl('view').add(new Option(name, n, false, n === pcb.view)));

  pcbEl('trim-row').hidden = !source.canTrim;
  pcbEl('trim').checked    = pcb.trim;
  pcbEl('mirror').setAttribute('aria-pressed', pcb.mirrored);
  pcbEl('invert').setAttribute('aria-pressed', pcb.inverted);

  pcbEl('width-row').hidden = source.kind === 'gerber';
  pcbEl('width').value      = pcb.mmPerPx ? cm(pcb.art.width * pcb.mmPerPx) : '';
  pcbEl('width-label').textContent = source.sizeKnown
    ? 'Not the right size? Type the real width'
    : 'Type the real width of your board';
  showSizeAndPrice();
}

function showSizeAndPrice() {
  const size   = boardSize();
  const tooBig = size && Math.max(size.w, size.h) > PCB_MAX_CM;
  const small  = size && !tooBig && (size.w < PCB_MIN_CM || size.h < PCB_MIN_CM);

  pcbEl('dim-w').textContent = size ? `${size.w} cm` : '? cm';
  pcbEl('dim-h').textContent = size ? `${size.h} cm` : '? cm';
  pcbEl('size').textContent  = size ? `${size.w} × ${size.h} cm` : 'Not known yet';

  pcbEl('size-note').textContent =
      !size   ? 'This picture does not say how big the board is. Type the width and we work out the height and price.'
    : tooBig  ? `The longest side we can make is ${PCB_MAX_CM} cm. Please check the size, or ask us on WhatsApp.`
    : small   ? `Our smallest board is ${PCB_MIN_CM} × ${PCB_MIN_CM} cm. Your circuit keeps its real size, on a ${size.madeW} × ${size.madeH} cm board.`
    : pcb.resize ? 'Worked out from the width you typed.'
    : 'Read from your file.';
  pcbEl('size-note').classList.toggle('warn', !size || tooBig);

  const ready = size && !tooBig;
  const qty   = boardQty();
  const each  = ready ? pcbPrice(size.w, size.h) : 0;
  pcbEl('price').textContent = ready ? 'Rs ' + (each * qty).toLocaleString() : '—';
  pcbEl('price-note').textContent = ready && qty > 1
    ? `${qty} boards, Rs ${each.toLocaleString()} each. Delivery is extra.`
    : 'Single-sided board. Delivery is extra.';
  pcbEl('add').disabled = !ready;
}

/* Draws the board as it will be made, mirrored if chosen */
function paintBoard(canvas, scale) {
  canvas.width  = Math.max(1, Math.round(pcb.art.width * scale));
  canvas.height = Math.max(1, Math.round(pcb.art.height * scale));
  const ctx = canvas.getContext('2d');
  if (pcb.mirrored) ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(pcb.art, 0, 0, canvas.width, canvas.height);
}


/* ══ ADD TO CART ════════════════════════════════ */

/* Black & white PNG that carries its real size, so it prints 1:1 */
async function productionFile(size) {
  const canvas = document.createElement('canvas');
  paintBoard(canvas, 1);
  const blob  = await new Promise(done => canvas.toBlob(done, 'image/png'));
  const bytes = new Uint8Array(await blob.arrayBuffer());

  const chunk = new DataView(new ArrayBuffer(21));
  const perMetre = Math.round(1000 / pcb.mmPerPx);
  chunk.setUint32(0, 9);
  chunk.setUint32(4, 0x70485973);   /* pHYs: pixels per metre */
  chunk.setUint32(8, perMetre);
  chunk.setUint32(12, perMetre);
  chunk.setUint8(16, 1);
  chunk.setUint32(17, crc32(new Uint8Array(chunk.buffer, 4, 13)));

  const headerEnd = 33;   /* PNG signature + first chunk */
  return new File([bytes.slice(0, headerEnd), chunk.buffer, bytes.slice(headerEnd)],
    `pcb-${size.w}x${size.h}cm-black-white.png`, { type: 'image/png' });
}

function crc32(bytes) {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

async function addPcbToCart() {
  const size   = boardSize();
  const button = pcbEl('add');
  button.disabled = true;

  try {
    /* Netlify takes up to 8 MB at a time. The black & white file is
       enough to make the board if the original is bigger than that. */
    const files = [await productionFile(size), ...pcb.files.filter(f => f.size < 7.5e6)];
    const line  = addLine({
      id: PCB_PRODUCT_ID,
      price: pcbPrice(size.w, size.h),
      label: `${size.madeW} × ${size.madeH} cm, single-sided`,
    });
    /* asIs: checkout must not shrink these, or the real size is lost */
    photos[line.key] = files.map(file => ({ file, url: '', asIs: true }));
    changeQty(line.key, boardQty() - 1);
    removeBoard();
    openCart();
    showToast('✅ Your PCB is in the cart!');
  } catch (error) {
    console.error(error);
    showPcbError('We could not add this board. Please try again.');
    button.disabled = false;
  }
}


/* ── START ── */
(function startPcb() {
  /* Uploaded files are lost when the page is reloaded, so a saved
     PCB line would arrive without its design. Take it out and say so. */
  const kept = cart.filter(line => line.id !== PCB_PRODUCT_ID);
  if (kept.length < cart.length) {
    cart = kept;
    refreshCart();
    showToast('Please upload your PCB again. The page was reloaded.');
  }

  const drop = pcbEl('drop');
  ['dragenter', 'dragover'].forEach(type => drop.addEventListener(type, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(type => drop.addEventListener(type, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => choosePcbFiles(e.dataTransfer.files));
  pcbEl('file').addEventListener('change', e => choosePcbFiles(e.target.files));

  pcbEl('view').addEventListener('change', e => {
    const view = +e.target.value;
    redrawBoard({ view, mirrored: pcb.source.mirrored ? pcb.source.mirrored(view) : pcb.mirrored });
  });
  pcbEl('trim').addEventListener('change', e => redrawBoard({ trim: e.target.checked }));
  pcbEl('mirror').addEventListener('click', () => { pcb.mirrored = !pcb.mirrored; showBoard(); });
  pcbEl('invert').addEventListener('click', () => redrawBoard({ inverted: !pcb.inverted }));
  pcbEl('width').addEventListener('input', e => setBoardWidth(e.target.value));
  pcbEl('qty').addEventListener('input', showSizeAndPrice);
  pcbEl('add').addEventListener('click', addPcbToCart);
})();
