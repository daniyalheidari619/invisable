/* OrbitWitness engine — tamper-evident record. A hash chain: each record commits to the one before it,
   so editing or removing any record changes every later hash. Signing and delivery to a third party are
   deployment steps; the chain is what makes a signed head meaningful. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.OW = root.OW || {}).evidence = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  function utf8(s) { var o = [], i, c; s = unescape(encodeURIComponent(s)); for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); o.push(c); } return o; }
  function sha256(str) {
    var b = utf8(str), l = b.length * 8, i, j, w = new Array(64);
    b.push(0x80); while (b.length % 64 !== 56) b.push(0);
    for (i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
    var h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    function r(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (i = 0; i < b.length; i += 64) {
      for (j = 0; j < 16; j++) w[j] = (b[i + 4 * j] << 24) | (b[i + 4 * j + 1] << 16) | (b[i + 4 * j + 2] << 8) | b[i + 4 * j + 3];
      for (j = 16; j < 64; j++) { var s0 = r(w[j - 15], 7) ^ r(w[j - 15], 18) ^ (w[j - 15] >>> 3), s1 = r(w[j - 2], 17) ^ r(w[j - 2], 19) ^ (w[j - 2] >>> 10); w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0; }
      var a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (j = 0; j < 64; j++) {
        var S1 = r(e, 6) ^ r(e, 11) ^ r(e, 25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K[j] + w[j]) | 0;
        var S0 = r(a, 2) ^ r(a, 13) ^ r(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }
    return h.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }
  /* Canonical JSON: keys sorted, so the same content always hashes the same. */
  function canon(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  var GENESIS = '0000000000000000000000000000000000000000000000000000000000000000';
  function append(chain, rec) {
    var prev = chain.length ? chain[chain.length - 1].hash : GENESIS;
    var body = { seq: chain.length + 1, t: rec.t, type: rec.type, payload: rec.payload, timeSource: rec.timeSource || 'unspecified', prev: prev };
    body.hash = sha256(canon(body));
    chain.push(body); return body;
  }
  function verify(chain) {
    var prev = GENESIS;
    for (var i = 0; i < chain.length; i++) {
      var r = chain[i], body = { seq: r.seq, t: r.t, type: r.type, payload: r.payload, timeSource: r.timeSource, prev: r.prev };
      if (r.prev !== prev) return { ok: false, at: i + 1, why: 'record ' + (i + 1) + ' does not point at the record before it' };
      if (r.seq !== i + 1) return { ok: false, at: i + 1, why: 'record ' + (i + 1) + ' has the wrong sequence number' };
      if (sha256(canon(body)) !== r.hash) return { ok: false, at: i + 1, why: 'record ' + (i + 1) + ' was altered after it was written' };
      prev = r.hash;
    }
    return { ok: true, head: prev, count: chain.length };
  }
  /* Build the record for a ladder run: one entry per level change. */
  function fromLadder(result, meta) {
    var chain = [];
    append(chain, { t: result.ticks.length ? result.ticks[0].t : 0, type: 'RUN', payload: { config: result.config, meta: meta || {} }, timeSource: (meta && meta.timeSource) || 'unspecified' });
    result.transitions.forEach(function (tr) {
      append(chain, { t: tr.t, type: 'LEVEL', payload: { from: result.levels[tr.from], to: result.levels[tr.to], reason: tr.reason, range_km: tr.range_km, elementSetEpoch: tr.obsT }, timeSource: (meta && meta.timeSource) || 'unspecified' });
    });
    return chain;
  }
  return { sha256: sha256, canon: canon, append: append, verify: verify, fromLadder: fromLadder, GENESIS: GENESIS };
});
