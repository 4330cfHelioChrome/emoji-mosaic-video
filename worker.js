// Runs off the main thread: finds the nearest emoji for every tile.
let feats = null, count = 0;
const cache = new Map();                      // quantized fingerprint -> emoji index

self.onmessage = e => {
  const m = e.data;
  if (m.type === 'init') { feats = m.feats; count = m.count; cache.clear(); return; }

  const { px, cols, rows, id } = m;           // px: RGBA of a (cols*2) x (rows*2) image
  const w = cols * 2, f = new Float32Array(12), res = new Uint16Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    for (let q = 0; q < 4; q++) {
      const i = ((r * 2 + (q >> 1)) * w + c * 2 + (q & 1)) * 4;
      f[q * 3] = px[i]; f[q * 3 + 1] = px[i + 1]; f[q * 3 + 2] = px[i + 2];
    }
    // Quantize to 4 bits/channel so similar tiles share a cached answer.
    let k1 = 0, k2 = 0;
    for (let k = 0; k < 6; k++) { k1 = k1 * 16 + (f[k] >> 4); k2 = k2 * 16 + (f[k + 6] >> 4); }
    const key = k1 * 16777216 + k2;           // two 24-bit halves, exact in a double
    let best = cache.get(key);
    if (best === undefined) {
      let bd = Infinity; best = 0;
      for (let p = 0, o = 0; p < count; p++, o += 12) {
        let s = 0, k = 0;
        for (; k < 12; k++) { const t = f[k] - feats[o + k]; s += t * t; if (s >= bd) break; }
        if (k === 12 && s < bd) { bd = s; best = p; }
      }
      cache.set(key, best);
    }
    res[r * cols + c] = best;
  }
  self.postMessage({ res, cols, rows, id }, [res.buffer]);
};
