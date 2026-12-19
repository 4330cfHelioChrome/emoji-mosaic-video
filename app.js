// ---------- 1. Build the emoji palette ----------
// Each emoji gets: a sprite (small canvas to draw later) and a 12-number
// color "fingerprint" (average RGB of its 4 quadrants) used for matching.
const SPRITE = 32;                    // sprite resolution in px
const palette = [];                   // { sprite, feat:[12 numbers] }

const RANGES = [[0x1F300, 0x1F64F], [0x1F680, 0x1F6FF], [0x1F900, 0x1F9FF], [0x1FA70, 0x1FAFF]];
const SKIP = new Set([0x1F3FB, 0x1F3FC, 0x1F3FD, 0x1F3FE, 0x1F3FF]); // skin-tone modifiers

function renderGlyph(ch) {
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = `${SPRITE * 0.85}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, SPRITE / 2, SPRITE / 2 + 2);
  return { c, g };
}

function buildPalette() {
  const tofu = renderGlyph(String.fromCodePoint(0x10FFFF)).g.getImageData(0, 0, SPRITE, SPRITE).data.join();
  for (const [lo, hi] of RANGES) {
    for (let cp = lo; cp <= hi; cp++) {
      if (SKIP.has(cp)) continue;
      const { c, g } = renderGlyph(String.fromCodePoint(cp));
      const d = g.getImageData(0, 0, SPRITE, SPRITE).data;
      if (d.join() === tofu) continue;             // missing glyph
      const feat = quadrantFeatures(d);
      if (!feat) continue;                         // blank glyph
      palette.push({ sprite: c, feat });
    }
  }
}

// Average color of 4 quadrants, alpha-blended over black.
function quadrantFeatures(d) {
  const sum = new Float64Array(12), half = SPRITE / 2;
  let opaque = 0;
  for (let y = 0; y < SPRITE; y++) for (let x = 0; x < SPRITE; x++) {
    const i = (y * SPRITE + x) * 4, a = d[i + 3] / 255, q = (y >= half ? 2 : 0) + (x >= half ? 1 : 0);
    opaque += a;
    sum[q * 3] += d[i] * a; sum[q * 3 + 1] += d[i + 1] * a; sum[q * 3 + 2] += d[i + 2] * a;
  }
  if (opaque < 20) return null;
  const n = half * half;
  return Array.from(sum, v => v / n);
}

// ---------- 2. Matching + drawing ----------
const out = document.getElementById('out');
const octx = out.getContext('2d');
const small = document.createElement('canvas');           // downscaled frame
const sctx = small.getContext('2d', { willReadFrequently: true });

let source = null;        // <img>, <video>, or webcam <video>
let tile = 16, outW = 960;

const worker = new Worker('worker.js');
let busy = false, frameId = 0;

function sendPalette() {
  const feats = new Float32Array(palette.length * 12);
  palette.forEach((p, i) => feats.set(p.feat, i * 12));
  worker.postMessage({ type: 'init', feats, count: palette.length });
}

// Main thread: grab pixels and post them. Skips the frame if the worker is still busy.
function render() {
  if (!source || !palette.length || busy) return;
  const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight;
  if (!sw || !sh) return;

  const cols = Math.max(1, Math.floor(outW / tile));
  const rows = Math.max(1, Math.round(cols * sh / sw));
  small.width = cols * 2; small.height = rows * 2;      // 2x2 pixels per tile
  sctx.drawImage(source, 0, 0, small.width, small.height);
  const px = sctx.getImageData(0, 0, small.width, small.height).data;
  busy = true;
  worker.postMessage({ type: 'frame', px, cols, rows, id: ++frameId }, [px.buffer]);
}

// Worker answered: draw the chosen emoji sprites.
worker.onmessage = e => {
  const { res, cols, rows } = e.data;
  busy = false;
  out.width = cols * tile; out.height = rows * tile;
  octx.fillStyle = '#000';
  octx.fillRect(0, 0, out.width, out.height);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    octx.drawImage(palette[res[r * cols + c]].sprite, c * tile, r * tile, tile, tile);
};

// ---------- 3. Animation loop ----------
let playing = true;
function loop() {
  if (playing) render();
  requestAnimationFrame(loop);
}

// ---------- 4. UI ----------
const $ = id => document.getElementById(id);
const status = $('status');

function setSource(el) {
  if (source && source.srcObject) source.srcObject.getTracks().forEach(t => t.stop());
  source = el;
  status.textContent = '';
}

$('file').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  if (f.type.startsWith('video/')) {
    const v = document.createElement('video');
    v.src = url; v.loop = true; v.muted = true; v.playsInline = true;
    v.onloadeddata = () => { v.play(); setSource(v); };
  } else {
    const img = new Image();               // animated GIFs animate when drawn from <img>
    img.onload = () => setSource(img);
    img.src = url;
  }
};

$('cam').onclick = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    const v = document.createElement('video');
    v.srcObject = stream; v.muted = true; v.playsInline = true;
    await v.play();
    setSource(v);
  } catch (err) { status.textContent = 'Webcam unavailable: ' + err.message; }
};

$('play').onclick = () => {
  playing = !playing;
  $('play').textContent = playing ? 'Pause' : 'Play';
  if (source && source.tagName === 'VIDEO' && !source.srcObject) playing ? source.play() : source.pause();
};
$('tile').oninput = e => { tile = +e.target.value; $('tileVal').value = tile; };
$('width').oninput = e => { outW = +e.target.value; $('widthVal').value = outW; };

$('snap').onclick = () => {
  const a = document.createElement('a');
  a.download = 'emoji-mosaic.png'; a.href = out.toDataURL('image/png'); a.click();
};

// Prefer MP4 (Chrome 126+, Safari); fall back to WebM (Firefox, older Chrome).
function pickFormat() {
  const options = [
    ['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm'],
  ];
  for (const [mime, ext] of options) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  return null;
}

let recorder, chunks = [];
$('rec').onclick = () => {
  const btn = $('rec');
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  const fmt = pickFormat();
  if (!fmt) { status.textContent = 'Recording is not supported in this browser.'; return; }
  chunks = [];
  recorder = new MediaRecorder(out.captureStream(30), { mimeType: fmt.mime, videoBitsPerSecond: 8e6 });
  recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    const a = document.createElement('a');
    a.download = `emoji-mosaic.${fmt.ext}`;
    a.href = URL.createObjectURL(new Blob(chunks, { type: fmt.mime.split(';')[0] }));
    a.click();
    btn.textContent = 'Record'; btn.classList.remove('recording');
    status.textContent = `Saved emoji-mosaic.${fmt.ext}`;
  };
  recorder.start();
  btn.textContent = 'Stop & save'; btn.classList.add('recording');
  status.textContent = `Recording as ${fmt.ext.toUpperCase()}... (keep tile size and width unchanged while recording)`;
};

// ---------- 5. Start ----------
buildPalette();
sendPalette();
status.textContent = `Palette ready: ${palette.length} emoji. Choose a file or webcam.`;
loop();
