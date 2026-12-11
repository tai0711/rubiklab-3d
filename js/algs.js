/* RubikLab Algorithms Library & SVG Generator */
(function () {
  'use strict';

  const STORAGE_KEY = 'rubiklab.algs.learned';

  // Standard Speedsolving/JPerm color scheme for diagrams (U = Yellow, D = White)
  const SIM_COLORS = {
    U: '#facc15',
    D: '#f8fafc',
    F: '#22c55e',
    B: '#2563eb',
    R: '#ef4444',
    L: '#f97316'
  };

  const OPP_FACE = { U: 'D', D: 'U', F: 'B', B: 'F', R: 'L', L: 'R' };

  /*************************************************************************
   * 1. INTERNAL FACELET SIMULATOR (2x2 & 3x3)
   *************************************************************************/
  function parseAlg(seq) {
    if (!seq) return [];
    const cleaned = String(seq).replace(/[()[\],]/g, ' ').trim();
    if (!cleaned) return [];
    const tokens = cleaned.split(/\s+/);
    const moves = [];
    for (const raw of tokens) {
      const m = /^([23]?)([RUFLDBrufldbMESxyz])(w?)(['2]?)$/.exec(raw);
      if (!m) continue;
      const count = m[1] ? parseInt(m[1], 10) : 0;
      const letter = m[2];
      const hasW = m[3] === 'w';
      const mod = m[4] || '';
      moves.push({ raw, count, letter, hasW, mod });
    }
    return moves;
  }

  function invertAlg(seq) {
    const moves = parseAlg(seq);
    const out = [];
    for (let i = moves.length - 1; i >= 0; i--) {
      const mv = moves[i];
      let mod = '';
      if (mv.mod === '2') mod = '2';
      else if (mv.mod === "'") mod = '';
      else mod = "'";
      out.push((mv.count ? String(mv.count) : '') + mv.letter + (mv.hasW ? 'w' : '') + mod);
    }
    return out.join(' ');
  }

  class CubeSim {
    constructor(n = 3) {
      this.n = n;
      this.reset();
    }

    reset() {
      const len = this.n * this.n;
      this.faces = {
        U: Array(len).fill('U'),
        D: Array(len).fill('D'),
        F: Array(len).fill('F'),
        B: Array(len).fill('B'),
        R: Array(len).fill('R'),
        L: Array(len).fill('L')
      };
    }

    clone() {
      const c = new CubeSim(this.n);
      for (const f of ['U', 'D', 'F', 'B', 'R', 'L']) {
        c.faces[f] = this.faces[f].slice();
      }
      return c;
    }

    rotFaceCW(arr) {
      const n = this.n;
      const out = Array(n * n);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          out[c * n + (n - 1 - r)] = arr[r * n + c];
        }
      }
      return out;
    }

    rotFaceCCW(arr) {
      const n = this.n;
      const out = Array(n * n);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          out[(n - 1 - c) * n + r] = arr[r * n + c];
        }
      }
      return out;
    }

    applyLayerCW(face, depth) {
      const n = this.n;
      const f = this.faces;
      const get = (fn, r, c) => f[fn][r * n + c];
      const set = (fn, r, c, v) => { f[fn][r * n + c] = v; };

      if (depth === 0) f[face] = this.rotFaceCW(f[face]);
      if (depth === n - 1) f[OPP_FACE[face]] = this.rotFaceCCW(f[OPP_FACE[face]]);

      const tmp = [];
      if (face === 'U') {
        const r = depth;
        for (let i = 0; i < n; i++) tmp[i] = get('F', r, i);
        for (let i = 0; i < n; i++) set('F', r, i, get('R', r, i));
        for (let i = 0; i < n; i++) set('R', r, i, get('B', r, i));
        for (let i = 0; i < n; i++) set('B', r, i, get('L', r, i));
        for (let i = 0; i < n; i++) set('L', r, i, tmp[i]);
      } else if (face === 'D') {
        const r = n - 1 - depth;
        for (let i = 0; i < n; i++) tmp[i] = get('F', r, i);
        for (let i = 0; i < n; i++) set('F', r, i, get('L', r, i));
        for (let i = 0; i < n; i++) set('L', r, i, get('B', r, i));
        for (let i = 0; i < n; i++) set('B', r, i, get('R', r, i));
        for (let i = 0; i < n; i++) set('R', r, i, tmp[i]);
      } else if (face === 'R') {
        const c = n - 1 - depth;
        const bc = depth;
        for (let i = 0; i < n; i++) tmp[i] = get('U', i, c);
        for (let i = 0; i < n; i++) set('U', i, c, get('F', i, c));
        for (let i = 0; i < n; i++) set('F', i, c, get('D', i, c));
        for (let i = 0; i < n; i++) set('D', i, c, get('B', n - 1 - i, bc));
        for (let i = 0; i < n; i++) set('B', n - 1 - i, bc, tmp[i]);
      } else if (face === 'L') {
        const c = depth;
        const bc = n - 1 - depth;
        for (let i = 0; i < n; i++) tmp[i] = get('U', i, c);
        for (let i = 0; i < n; i++) set('U', i, c, get('B', n - 1 - i, bc));
        for (let i = 0; i < n; i++) set('B', n - 1 - i, bc, get('D', i, c));
        for (let i = 0; i < n; i++) set('D', i, c, get('F', i, c));
        for (let i = 0; i < n; i++) set('F', i, c, tmp[i]);
      } else if (face === 'F') {
        const ur = n - 1 - depth;
        const dr = depth;
        const lc = n - 1 - depth;
        const rc = depth;
        for (let i = 0; i < n; i++) tmp[i] = get('U', ur, i);
        for (let i = 0; i < n; i++) set('U', ur, i, get('L', n - 1 - i, lc));
        for (let i = 0; i < n; i++) set('L', n - 1 - i, lc, get('D', dr, n - 1 - i));
        for (let i = 0; i < n; i++) set('D', dr, n - 1 - i, get('R', i, rc));
        for (let i = 0; i < n; i++) set('R', i, rc, tmp[i]);
      } else if (face === 'B') {
        const ur = depth;
        const dr = n - 1 - depth;
        const lc = depth;
        const rc = n - 1 - depth;
        for (let i = 0; i < n; i++) tmp[i] = get('U', ur, i);
        for (let i = 0; i < n; i++) set('U', ur, i, get('R', i, rc));
        for (let i = 0; i < n; i++) set('R', i, rc, get('D', dr, n - 1 - i));
        for (let i = 0; i < n; i++) set('D', dr, n - 1 - i, get('L', n - 1 - i, lc));
        for (let i = 0; i < n; i++) set('L', n - 1 - i, lc, tmp[i]);
      }
    }

    applyMoveObj(mv) {
      const n = this.n;
      const times = mv.mod === '2' ? 2 : (mv.mod === "'" ? 3 : 1);
      const l = mv.letter;
      let face = null;
      let depths = [];

      if (l === 'x' || l === 'y' || l === 'z') {
        face = l === 'x' ? 'R' : (l === 'y' ? 'U' : 'F');
        for (let d = 0; d < n; d++) depths.push(d);
      } else if (l === 'M' || l === 'E' || l === 'S') {
        if (n < 3) return;
        face = l === 'M' ? 'L' : (l === 'E' ? 'D' : 'F');
        depths = [Math.floor(n / 2)];
      } else {
        const isLower = l >= 'a' && l <= 'z';
        face = l.toUpperCase();
        if (isLower || mv.hasW) {
          const maxD = Math.min(n, mv.count || 2);
          for (let d = 0; d < maxD; d++) depths.push(d);
        } else {
          depths = [0];
        }
      }

      for (let t = 0; t < times; t++) {
        for (const d of depths) this.applyLayerCW(face, d);
      }
    }

    applySeq(seq) {
      const moves = parseAlg(seq);
      for (const mv of moves) this.applyMoveObj(mv);
      return this;
    }

    isSolved() {
      for (const f of ['U', 'D', 'F', 'B', 'R', 'L']) {
        const c = this.faces[f][0];
        if (!this.faces[f].every(x => x === c)) return false;
      }
      return true;
    }
  }

  function isF2LIntact3x3(sim) {
    const f = sim.faces;
    if (f.U[4] !== 'U' || f.D[4] !== 'D') return false;
    if (!f.D.every(c => c === f.D[4])) return false;
    for (const s of ['F', 'R', 'B', 'L']) {
      const ctr = f[s][4];
      for (let i = 3; i < 9; i++) {
        if (f[s][i] !== ctr) return false;
      }
    }
    return true;
  }

  function isSolvedWithAUF(sim) {
    for (let k = 0; k < 4; k++) {
      const test = sim.clone();
      for (let i = 0; i < k; i++) test.applyLayerCW('U', 0);
      if (test.isSolved()) return k;
    }
    return -1;
  }

  function stateFromInverse(n, alg) {
    const sim = new CubeSim(n);
    sim.applySeq(invertAlg(alg));
    return sim;
  }

  /*************************************************************************
   * 2. SVG DIAGRAM GENERATORS
   *************************************************************************/
  function renderOllSvg(alg, n = 3) {
    const sim = stateFromInverse(n, alg);
    const f = sim.faces;
    const size = 110;
    const pad = 16;
    const grid = size - pad * 2; // 78
    const cell = grid / n;
    const stripThick = 8;
    const gap = 2;

    let rects = '';
    // U face
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const isU = f.U[r * n + c] === 'U';
        const x = pad + c * cell + 1;
        const y = pad + r * cell + 1;
        const w = cell - 2;
        rects += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" rx="3" fill="${isU ? SIM_COLORS.U : '#334155'}" stroke="#0f172a" stroke-width="1"/>`;
      }
    }

    // Side strips: B (top), F (bottom), L (left), R (right)
    for (let i = 0; i < n; i++) {
      const bIsU = f.B[n - 1 - i] === 'U';
      const fIsU = f.F[i] === 'U';
      const lIsU = f.L[i] === 'U';
      const rIsU = f.R[n - 1 - i] === 'U';

      const cx = pad + i * cell + 1.5;
      const cy = pad + i * cell + 1.5;
      const len = cell - 3;

      // Top (B)
      rects += `<rect x="${cx.toFixed(1)}" y="${(pad - stripThick - gap).toFixed(1)}" width="${len.toFixed(1)}" height="${stripThick}" rx="2" fill="${bIsU ? SIM_COLORS.U : '#1e293b'}" stroke="#0f172a" stroke-width="0.8"/>`;
      // Bottom (F)
      rects += `<rect x="${cx.toFixed(1)}" y="${(pad + grid + gap).toFixed(1)}" width="${len.toFixed(1)}" height="${stripThick}" rx="2" fill="${fIsU ? SIM_COLORS.U : '#1e293b'}" stroke="#0f172a" stroke-width="0.8"/>`;
      // Left (L)
      rects += `<rect x="${(pad - stripThick - gap).toFixed(1)}" y="${cy.toFixed(1)}" width="${stripThick}" height="${len.toFixed(1)}" rx="2" fill="${lIsU ? SIM_COLORS.U : '#1e293b'}" stroke="#0f172a" stroke-width="0.8"/>`;
      // Right (R)
      rects += `<rect x="${(pad + grid + gap).toFixed(1)}" y="${cy.toFixed(1)}" width="${stripThick}" height="${len.toFixed(1)}" rx="2" fill="${rIsU ? SIM_COLORS.U : '#1e293b'}" stroke="#0f172a" stroke-width="0.8"/>`;
    }

    return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
  }

  function getPieceSignatureU(sim, n, r, c) {
    const f = sim.faces;
    const isCorner = (r === 0 || r === n - 1) && (c === 0 || c === n - 1);
    if (isCorner) {
      if (r === 0 && c === 0) return [f.B[n - 1], f.L[0]].sort().join('');
      if (r === 0 && c === n - 1) return [f.B[0], f.R[n - 1]].sort().join('');
      if (r === n - 1 && c === 0) return [f.F[0], f.L[n - 1]].sort().join('');
      if (r === n - 1 && c === n - 1) return [f.F[n - 1], f.R[0]].sort().join('');
    }
    if (n === 3) {
      if (r === 0 && c === 1) return f.B[1];
      if (r === 1 && c === 0) return f.L[1];
      if (r === 1 && c === 2) return f.R[1];
      if (r === 2 && c === 1) return f.F[1];
    }
    return '';
  }

  function renderPllSvg(alg, n = 3) {
    const sim = stateFromInverse(n, alg);
    const after = sim.clone().applySeq(alg);
    const auf = isSolvedWithAUF(after);
    if (auf > 0) {
      for (let i = 0; i < auf; i++) sim.applyLayerCW('U', 0);
    }

    const f = sim.faces;
    const size = 110;
    const pad = 16;
    const grid = size - pad * 2;
    const cell = grid / n;
    const stripThick = 8;
    const gap = 2;

    let rects = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const col = SIM_COLORS[f.U[r * n + c]] || SIM_COLORS.U;
        const x = pad + c * cell + 1;
        const y = pad + r * cell + 1;
        const w = cell - 2;
        rects += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" rx="3" fill="${col}" stroke="#0f172a" stroke-width="1"/>`;
      }
    }

    for (let i = 0; i < n; i++) {
      const bCol = SIM_COLORS[f.B[n - 1 - i]] || '#64748b';
      const fCol = SIM_COLORS[f.F[i]] || '#64748b';
      const lCol = SIM_COLORS[f.L[i]] || '#64748b';
      const rCol = SIM_COLORS[f.R[n - 1 - i]] || '#64748b';

      const cx = pad + i * cell + 1.5;
      const cy = pad + i * cell + 1.5;
      const len = cell - 3;

      rects += `<rect x="${cx.toFixed(1)}" y="${(pad - stripThick - gap).toFixed(1)}" width="${len.toFixed(1)}" height="${stripThick}" rx="2" fill="${bCol}" stroke="#0f172a" stroke-width="0.8"/>`;
      rects += `<rect x="${cx.toFixed(1)}" y="${(pad + grid + gap).toFixed(1)}" width="${len.toFixed(1)}" height="${stripThick}" rx="2" fill="${fCol}" stroke="#0f172a" stroke-width="0.8"/>`;
      rects += `<rect x="${(pad - stripThick - gap).toFixed(1)}" y="${cy.toFixed(1)}" width="${stripThick}" height="${len.toFixed(1)}" rx="2" fill="${lCol}" stroke="#0f172a" stroke-width="0.8"/>`;
      rects += `<rect x="${(pad + grid + gap).toFixed(1)}" y="${cy.toFixed(1)}" width="${stripThick}" height="${len.toFixed(1)}" rx="2" fill="${rCol}" stroke="#0f172a" stroke-width="0.8"/>`;
    }

    // Build solved home lookup
    const solved = new CubeSim(n);
    const slots = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (n === 3 && r === 1 && c === 1) continue;
        slots.push({ r, c, key: `${r},${c}`, sig: getPieceSignatureU(solved, n, r, c) });
      }
    }
    const homeBySig = {};
    for (const s of slots) homeBySig[s.sig] = s;

    const perm = {};
    for (const s of slots) {
      const curSig = getPieceSignatureU(sim, n, s.r, s.c);
      const dest = homeBySig[curSig];
      if (dest && dest.key !== s.key) {
        perm[s.key] = dest.key;
      }
    }

    const coord = (key) => {
      const [r, c] = key.split(',').map(Number);
      return [pad + (c + 0.5) * cell, pad + (r + 0.5) * cell];
    };

    const uid = 'pll_' + Math.random().toString(36).slice(2, 8);
    let arrows = `<defs>
      <marker id="${uid}_end" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#0f172a"/>
      </marker>
    </defs>`;

    const seenSwap = new Set();
    for (const fromKey of Object.keys(perm)) {
      const toKey = perm[fromKey];
      const isSwap = perm[toKey] === fromKey;
      const pairId = [fromKey, toKey].sort().join('|');
      if (isSwap && seenSwap.has(pairId)) continue;
      if (isSwap) seenSwap.add(pairId);

      const [x1, y1] = coord(fromKey);
      const [x2, y2] = coord(toKey);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const trimS = isSwap ? 6 : 4;
      const trimE = 6;
      const sx = x1 + ux * trimS;
      const sy = y1 + uy * trimS;
      const ex = x2 - ux * trimE;
      const ey = y2 - uy * trimE;

      // Halo + crisp dark arrow
      arrows += `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="rgba(255,255,255,0.65)" stroke-width="3.6" stroke-linecap="round"/>`;
      arrows += `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#0f172a" stroke-width="2" stroke-linecap="round" marker-end="url(#${uid}_end)"${isSwap ? ` marker-start="url(#${uid}_end)"` : ''}/>`;
    }

    return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">${rects}${arrows}</svg>`;
  }

  // Target piece detection for F2L (White-Green-Red corner {D,F,R}, Green-Red edge {F,R})
  const CORNERS_3X3 = [
    [['U', 8], ['F', 2], ['R', 0]],
    [['U', 6], ['F', 0], ['L', 2]],
    [['U', 0], ['B', 2], ['L', 0]],
    [['U', 2], ['B', 0], ['R', 2]],
    [['D', 2], ['F', 8], ['R', 6]],
    [['D', 0], ['F', 6], ['L', 8]],
    [['D', 6], ['B', 8], ['L', 6]],
    [['D', 8], ['B', 6], ['R', 8]]
  ];

  const EDGES_3X3 = [
    [['U', 7], ['F', 1]],
    [['U', 5], ['R', 1]],
    [['U', 1], ['B', 1]],
    [['U', 3], ['L', 1]],
    [['F', 5], ['R', 3]],
    [['F', 3], ['L', 5]],
    [['B', 3], ['R', 5]],
    [['B', 5], ['L', 3]],
    [['D', 1], ['F', 7]],
    [['D', 5], ['R', 7]],
    [['D', 7], ['B', 7]],
    [['D', 3], ['L', 7]]
  ];

  function renderF2LSvg(alg) {
    const sim = stateFromInverse(3, alg);
    const f = sim.faces;
    const highlight = new Set();

    for (const c of CORNERS_3X3) {
      const cols = c.map(([fn, idx]) => f[fn][idx]).sort().join('');
      if (cols === 'DFR') {
        for (const [fn, idx] of c) highlight.add(`${fn}:${idx}`);
      }
    }
    for (const e of EDGES_3X3) {
      const cols = e.map(([fn, idx]) => f[fn][idx]).sort().join('');
      if (cols === 'FR') {
        for (const [fn, idx] of e) highlight.add(`${fn}:${idx}`);
      }
    }

    const originX = 58;
    const originY = 56;
    const vR = [13.5, -7.5];
    const vL = [-13.5, -7.5];
    const vD = [0, 15];

    const add = (p, a, s) => [p[0] + a[0] * s, p[1] + a[1] * s];
    const insetPoly = (pts, k = 0.11) => {
      const cx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4;
      const cy = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
      return pts.map(p => [cx + (p[0] - cx) * (1 - k), cy + (p[1] - cy) * (1 - k)]);
    };
    const polyPts = (pts) => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

    const shouldColor = (fn, idx) => {
      if (highlight.has(`${fn}:${idx}`)) return true;
      if (idx === 4) return true; // centers
      if ((fn === 'F' || fn === 'R') && idx >= 3) {
        // Show solved base pieces in F2L rows, dim unrelated pieces in FR slot
        const isFR = (fn === 'F' && (idx === 5 || idx === 8)) || (fn === 'R' && (idx === 3 || idx === 6));
        if (!isFR) return true;
        return f[fn][idx] === fn;
      }
      return false;
    };

    const getFill = (fn, idx) => {
      if (shouldColor(fn, idx)) return SIM_COLORS[f[fn][idx]] || '#475569';
      return '#334155';
    };

    let svg = '';

    // U face: U8 is at origin (r=2, c=2). Going back-left is c:2->0, back-right is r:2->0
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        const dc = 2 - c;
        const dr = 2 - r;
        const p0 = add(add([originX, originY], vL, dc), vR, dr);
        const p1 = add(p0, vL, 1);
        const p2 = add(p1, vR, 1);
        const p3 = add(p0, vR, 1);
        const pts = insetPoly([p0, p1, p2, p3]);
        svg += `<polygon points="${polyPts(pts)}" fill="${getFill('U', idx)}" stroke="#0f172a" stroke-width="1"/>`;
      }
    }

    // F face: F2 (r=0, c=2) is at origin. Left is vL (c:2->0), down is vD (r:0->2)
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        const dc = 2 - c;
        const p0 = add(add([originX, originY], vL, dc), vD, r);
        const p1 = add(p0, vL, 1);
        const p2 = add(p1, vD, 1);
        const p3 = add(p0, vD, 1);
        const pts = insetPoly([p0, p1, p2, p3]);
        svg += `<polygon points="${polyPts(pts)}" fill="${getFill('F', idx)}" stroke="#0f172a" stroke-width="1"/>`;
      }
    }

    // R face: R0 (r=0, c=0) is at origin. Right is vR (c:0->2), down is vD (r:0->2)
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        const p0 = add(add([originX, originY], vR, c), vD, r);
        const p1 = add(p0, vR, 1);
        const p2 = add(p1, vD, 1);
        const p3 = add(p0, vD, 1);
        const pts = insetPoly([p0, p1, p2, p3]);
        svg += `<polygon points="${polyPts(pts)}" fill="${getFill('R', idx)}" stroke="#0f172a" stroke-width="1"/>`;
      }
    }

    // Hint chips on UL and UB edges ONLY if target corner/edge has a sticker on B or L top row
    const backSide = [
      ['B', 2, add(add([originX, originY], vL, 2.5), vR, 3.2)],
      ['B', 1, add(add([originX, originY], vL, 1.5), vR, 3.2)],
      ['B', 0, add(add([originX, originY], vL, 0.5), vR, 3.2)],
      ['L', 0, add(add([originX, originY], vL, 3.2), vR, 2.5)],
      ['L', 1, add(add([originX, originY], vL, 3.2), vR, 1.5)],
      ['L', 2, add(add([originX, originY], vL, 3.2), vR, 0.5)]
    ];
    for (const [fn, idx, pt] of backSide) {
      if (highlight.has(`${fn}:${idx}`)) {
        const col = SIM_COLORS[f[fn][idx]];
        svg += `<circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="3.6" fill="${col}" stroke="#0f172a" stroke-width="1"/>`;
      }
    }

    return `<svg viewBox="0 0 116 112" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function renderPbl2x2Svg(mode) {
    // mode: 'adj-adj', 'adj-diag', 'diag-diag', 'adj-top', 'diag-top'
    let svg = '';
    const drawLayer = (yTop, barType) => {
      const cols = barType === 'solved' ? ['#22c55e', '#22c55e', '#ef4444', '#ef4444']
        : barType === 'adj' ? ['#22c55e', '#22c55e', '#ef4444', '#f97316']
        : ['#22c55e', '#2563eb', '#ef4444', '#f97316'];
      svg += `<rect x="24" y="${yTop}" width="32" height="22" rx="4" fill="${cols[0]}" stroke="#0f172a" stroke-width="1.5"/>`;
      svg += `<rect x="58" y="${yTop}" width="32" height="22" rx="4" fill="${cols[1]}" stroke="#0f172a" stroke-width="1.5"/>`;
      if (barType === 'adj') {
        svg += `<line x1="30" y1="${yTop + 11}" x2="84" y2="${yTop + 11}" stroke="#0f172a" stroke-width="2.5" stroke-dasharray="3,2"/>`;
      } else if (barType === 'diag') {
        svg += `<path d="M 32 ${yTop + 6} L 82 ${yTop + 16} M 82 ${yTop + 6} L 32 ${yTop + 16}" stroke="#0f172a" stroke-width="2.2"/>`;
      }
    };
    const [top, bot] = mode.split('-');
    drawLayer(22, top);
    drawLayer(56, bot);
    svg += `<text x="57" y="96" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="700">2x2 PBL</text>`;
    return `<svg viewBox="0 0 114 106" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function render4x4Svg(kind) {
    let svg = '';
    const pad = 16;
    const cell = 19.5;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        let fill = '#facc15';
        if (kind === 'oll-parity' && r === 3 && (c === 1 || c === 2)) fill = '#334155';
        if (kind === 'edge-pair' && ((r === 0 && (c === 1 || c === 2)) || (r === 3 && (c === 1 || c === 2)))) fill = '#38bdf8';
        svg += `<rect x="${pad + c * cell + 1}" y="${pad + r * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="3" fill="${fill}" stroke="#0f172a" stroke-width="1"/>`;
      }
    }
    if (kind === 'oll-parity') {
      svg += `<rect x="${pad + cell + 1}" y="96" width="${cell - 2}" height="7" rx="2" fill="#facc15"/>`;
      svg += `<rect x="${pad + 2 * cell + 1}" y="96" width="${cell - 2}" height="7" rx="2" fill="#facc15"/>`;
    } else if (kind === 'pll-parity') {
      svg += `<path d="M 55 24 L 55 86" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>`;
      svg += `<polygon points="55,19 50,27 60,27" fill="#0f172a"/>`;
      svg += `<polygon points="55,91 50,83 60,83" fill="#0f172a"/>`;
    } else if (kind === 'pll-adj') {
      svg += `<path d="M 55 24 L 86 55" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>`;
      svg += `<circle cx="55" cy="24" r="3" fill="#0f172a"/><circle cx="86" cy="55" r="3" fill="#0f172a"/>`;
    }
    return `<svg viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function renderPyraSvg(kind) {
    let svg = `
      <polygon points="55,12 14,90 96,90" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>
      <polygon points="55,12 34.5,51 75.5,51" fill="#facc15" stroke="#0f172a" stroke-width="1"/>
      <polygon points="34.5,51 14,90 55,90" fill="#22c55e" stroke="#0f172a" stroke-width="1"/>
      <polygon points="75.5,51 55,90 96,90" fill="#ef4444" stroke="#0f172a" stroke-width="1"/>
      <polygon points="34.5,51 75.5,51 55,90" fill="#2563eb" stroke="#0f172a" stroke-width="1"/>
    `;
    if (kind === 'cycle') {
      svg += `<circle cx="55" cy="60" r="14" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-dasharray="18 5"/>`;
    } else if (kind === 'flip') {
      svg += `<path d="M 42 54 L 68 54" stroke="#f8fafc" stroke-width="2.8" stroke-linecap="round"/>`;
    } else {
      svg += `<path d="M 38 72 L 55 42 L 72 72 Z" fill="none" stroke="#f8fafc" stroke-width="2"/>`;
    }
    return `<svg viewBox="0 0 110 104" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function renderSkewbSvg(kind) {
    let svg = `
      <rect x="17" y="17" width="76" height="76" rx="8" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>
      <polygon points="17,17 55,17 17,55" fill="#facc15" stroke="#0f172a" stroke-width="1"/>
      <polygon points="93,17 93,55 55,17" fill="#facc15" stroke="#0f172a" stroke-width="1"/>
      <polygon points="17,93 17,55 55,93" fill="#facc15" stroke="#0f172a" stroke-width="1"/>
      <polygon points="93,93 55,93 93,55" fill="#facc15" stroke="#0f172a" stroke-width="1"/>
      <polygon points="55,17 93,55 55,93 17,55" fill="${kind === 'sledge' ? '#22c55e' : '#38bdf8'}" stroke="#0f172a" stroke-width="1.5"/>
    `;
    if (kind === 'u') {
      svg += `<path d="M 42 55 L 68 55 M 62 49 L 68 55 L 62 61" stroke="#0f172a" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
    } else if (kind === 'h') {
      svg += `<path d="M 38 55 L 72 55 M 55 38 L 55 72" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/>`;
    } else if (kind === 'z') {
      svg += `<path d="M 40 42 L 70 68 M 70 42 L 40 68" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round"/>`;
    }
    return `<svg viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function renderMirrorSvg(is2x2 = false) {
    const svg = is2x2
      ? `<rect x="20" y="20" width="28" height="22" rx="4" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.5"/>
         <rect x="52" y="20" width="38" height="22" rx="4" fill="#94a3b8" stroke="#0f172a" stroke-width="1.5"/>
         <rect x="20" y="46" width="28" height="44" rx="4" fill="#94a3b8" stroke="#0f172a" stroke-width="1.5"/>
         <rect x="52" y="46" width="38" height="44" rx="4" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.5"/>`
      : `<rect x="16" y="16" width="18" height="18" rx="3" fill="#94a3b8" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="36" y="16" width="26" height="18" rx="3" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="64" y="16" width="32" height="18" rx="3" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="16" y="36" width="18" height="26" rx="3" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="36" y="36" width="26" height="26" rx="3" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="64" y="36" width="32" height="26" rx="3" fill="#94a3b8" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="16" y="64" width="18" height="32" rx="3" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="36" y="64" width="26" height="32" rx="3" fill="#94a3b8" stroke="#0f172a" stroke-width="1.2"/>
         <rect x="64" y="64" width="32" height="32" rx="3" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.2"/>`;
    return `<svg viewBox="0 0 112 112" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function renderGeneric3x3Svg(alg) {
    // Simple 3x3 OLL/state preview
    return renderOllSvg(alg, 3);
  }

  /*************************************************************************
   * 3. ALGORITHM CATALOG DATA
   *************************************************************************/
  const PUZZLES = [
    { id: '3x3', name: '3x3x3' },
    { id: '2x2', name: '2x2x2' },
    { id: '4x4', name: '4x4x4' },
    { id: 'pyraminx', name: 'Pyraminx' },
    { id: 'skewb', name: 'Skewb' },
    { id: 'mirror', name: 'Mirror Cube' }
  ];

  const SETS_BY_PUZZLE = {
    '3x3': [
      { id: 'all', name: 'Tất cả' },
      { id: 'lbl', name: 'Beginner LBL' },
      { id: 'oll2', name: '2-Look OLL' },
      { id: 'pll2', name: '2-Look PLL' },
      { id: 'oll57', name: 'Full OLL (57)' },
      { id: 'pll21', name: 'Full PLL (21)' },
      { id: 'f2l41', name: 'F2L (41)' }
    ],
    '2x2': [
      { id: 'all', name: 'Tất cả' },
      { id: 'ortega-oll', name: 'Ortega OLL (7)' },
      { id: 'ortega-pbl', name: 'Ortega PBL (5)' },
      { id: 'cll', name: 'CLL (40)' }
    ],
    '4x4': [
      { id: 'all', name: 'Tất cả' },
      { id: 'oll-parity', name: 'OLL Parity' },
      { id: 'pll-parity', name: 'PLL Parity' },
      { id: 'edge-pairing', name: 'Edge Pairing' }
    ],
    'pyraminx': [
      { id: 'all', name: 'Tất cả' },
      { id: 'l4e', name: 'L4E / Top-First' }
    ],
    'skewb': [
      { id: 'all', name: 'Tất cả' },
      { id: 'basics', name: 'Sledge / Hedge & Perm' }
    ],
    'mirror': [
      { id: 'all', name: 'Tất cả' },
      { id: 'mirror3', name: 'Mirror 3x3' },
      { id: 'mirror2', name: 'Mirror 2x2' }
    ]
  };

  // Full OLL 57
  const OLL_57 = [
    // Dot (8)
    { id: '3x3-oll-01', name: 'OLL 1 (Runway)', group: 'Dot', seq: "R U2 R2 F R F' U2 R' F R F'", desc: 'Không có cạnh vàng nào hướng lên; hai đèn pha đối diện.' },
    { id: '3x3-oll-02', name: 'OLL 2 (Zamboni)', group: 'Dot', seq: "F R U R' U' F' f R U R' U' f'", desc: 'Chấm tâm, hai cạnh bên trái có đèn pha, phải tách lẻ.' },
    { id: '3x3-oll-03', name: 'OLL 3 (Anti-Mouse)', group: 'Dot', seq: "f R U R' U' f' U' F R U R' U' F'", desc: 'Chấm tâm kèm 1 góc vàng đã lật ở UFR.' },
    { id: '3x3-oll-04', name: 'OLL 4 (Mouse)', group: 'Dot', seq: "f R U R' U' f' U F R U R' U' F'", desc: 'Đối xứng OLL 3: chấm tâm kèm 1 góc vàng ở UBR.' },
    { id: '3x3-oll-17', name: 'OLL 17 (Slash)', group: 'Dot', seq: "R U R' U R' F R F' U2 R' F R F'", desc: 'Chấm tâm với 2 góc chéo nhau đã hướng lên.' },
    { id: '3x3-oll-18', name: 'OLL 18 (Crown)', group: 'Dot', seq: "r U R' U R U2 r2 U' R U' R' U2 r", desc: 'Chấm tâm + 2 góc vàng kề nhau bên trên (như vương miện).' },
    { id: '3x3-oll-19', name: 'OLL 19 (Bunny)', group: 'Dot', seq: "r' R U R U R' U' r R2 F R F'", desc: 'Chấm tâm + 2 góc vàng kề nhau, không có đèn pha ở mặt đối diện.' },
    { id: '3x3-oll-20', name: 'OLL 20 (X-Shape)', group: 'Dot', seq: "r U R' U' M2 U R U' R' U' M'", desc: 'Chấm tâm + cả 4 góc vàng đã hướng lên (hình chữ X).' },

    // Square (2)
    { id: '3x3-oll-05', name: 'OLL 5 (Lefty Square)', group: 'Square', seq: "r' U2 R U R' U r", desc: 'Khối vuông 2x2 màu vàng ở góc sau phải.' },
    { id: '3x3-oll-06', name: 'OLL 6 (Righty Square)', group: 'Square', seq: "r U2 R' U' R U' r'", desc: 'Khối vuông 2x2 màu vàng ở góc trước phải.' },

    // Small lightning (4)
    { id: '3x3-oll-07', name: 'OLL 7 (Wide Sune)', group: 'Small lightning', seq: "r U R' U R U2 r'", desc: 'Tia chớp nhỏ, tương tự Sune với bước r.' },
    { id: '3x3-oll-08', name: 'OLL 8 (Left Wide Sune)', group: 'Small lightning', seq: "r' U' R U' R' U2 r", desc: 'Đối xứng của OLL 7 ở phía bên trái/sau.' },
    { id: '3x3-oll-11', name: 'OLL 11 (Downstairs)', group: 'Small lightning', seq: "r' R2 U R' U R U2 R' U M'", desc: 'Tia chớp nhỏ có khối 2 viên ở bên phải.' },
    { id: '3x3-oll-12', name: 'OLL 12 (Upstairs)', group: 'Small lightning', seq: "M' R' U' R U' R' U2 R U' R r'", desc: 'Đối xứng của OLL 11.' },

    // Fish (4)
    { id: '3x3-oll-09', name: 'OLL 9 (Kite)', group: 'Fish', seq: "R U R' U' R' F R2 U R' U' F'", desc: 'Hình con cá không đối xứng, mũi hướng góc trước trái.' },
    { id: '3x3-oll-10', name: 'OLL 10 (Anti-Kite)', group: 'Fish', seq: "R U R' U R' F R F' R U2 R'", desc: 'Hình con cá đối xứng với OLL 9.' },
    { id: '3x3-oll-35', name: 'OLL 35 (Fish Salad)', group: 'Fish', seq: "R U2 R2 F R F' R U2 R'", desc: 'Hình con cá với 2 góc vàng kề nhau nhìn về phía trước/phải.' },
    { id: '3x3-oll-37', name: 'OLL 37 (Mounted Fish)', group: 'Fish', seq: "F R' F' R U R U' R'", desc: 'Hình con cá ngắn nhất (8 bước), 2 cạnh kề + 2 góc.' },

    // Knight (4)
    { id: '3x3-oll-13', name: 'OLL 13 (Gun)', group: 'Knight', seq: "F U R U' R2 F' R U R U' R'", desc: 'Hình quân mã với thanh 3 ô vàng ở mặt trước.' },
    { id: '3x3-oll-14', name: 'OLL 14 (Anti-Gun)', group: 'Knight', seq: "R' F R U R' F' R F U' F'", desc: 'Đối xứng của OLL 13.' },
    { id: '3x3-oll-15', name: 'OLL 15 (Squeegee)', group: 'Knight', seq: "r' U' r R' U' R U r' U r", desc: 'Hình quân mã không có thanh 3 ô ở trước.' },
    { id: '3x3-oll-16', name: 'OLL 16 (Anti-Squeegee)', group: 'Knight', seq: "r U r' R U R' U' r U' r'", desc: 'Đối xứng của OLL 15.' },

    // Cross/OCLL (7)
    { id: '3x3-oll-21', name: 'OLL 21 (H / Double Headlights)', group: 'Cross/OCLL', seq: "R U2 R' U' R U R' U' R U' R'", desc: 'Dấu cộng vàng đầy đủ + 2 cặp đèn pha đối diện.' },
    { id: '3x3-oll-22', name: 'OLL 22 (Pi / Bruno)', group: 'Cross/OCLL', seq: "R U2 R2 U' R2 U' R2 U2 R", desc: 'Dấu cộng vàng + 1 đèn pha trái, 2 góc tách bên phải.' },
    { id: '3x3-oll-23', name: 'OLL 23 (U / Headlights)', group: 'Cross/OCLL', seq: "R2 D' R U2 R' D R U2 R", desc: 'Dấu cộng vàng + 2 góc trước hướng ra trước (đèn pha).' },
    { id: '3x3-oll-24', name: 'OLL 24 (T / Chameleon)', group: 'Cross/OCLL', seq: "r U R' U' r' F R F'", desc: 'Dấu cộng vàng + 2 góc trước hướng trái/phải ngược nhau.' },
    { id: '3x3-oll-25', name: 'OLL 25 (L / Bowtie)', group: 'Cross/OCLL', seq: "F' r U R' U' r' F R", desc: 'Dấu cộng vàng + 2 góc đối chéo nhau đã hướng lên.' },
    { id: '3x3-oll-26', name: 'OLL 26 (Anti-Sune)', group: 'Cross/OCLL', seq: "R U2 R' U' R U' R'", desc: 'Dấu cộng vàng + đúng 1 góc vàng ở UBR.' },
    { id: '3x3-oll-27', name: 'OLL 27 (Sune)', group: 'Cross/OCLL', seq: "R U R' U R U2 R'", desc: 'Dấu cộng vàng + đúng 1 góc vàng ở UFL (nhanh nhất).' },

    // All-edges-oriented (2)
    { id: '3x3-oll-28', name: 'OLL 28 (Stealth)', group: 'All-edges-oriented', seq: "r U R' U' M U R U' R'", desc: 'Tất cả cạnh đã lật đúng; 2 góc kề sai hướng.' },
    { id: '3x3-oll-57', name: 'OLL 57 (H / Mummy)', group: 'All-edges-oriented', seq: "R U R' U' M' U R U' r'", desc: 'Tất cả cạnh đã lật đúng; 2 góc đối diện sai hướng (chữ H).' },

    // Awkward (4)
    { id: '3x3-oll-29', name: 'OLL 29 (Spotted Chameleon)', group: 'Awkward', seq: "R U R' U' R U' R' F' U' F R U R'", desc: 'Hình chữ T lệch (Awkward) với đèn pha ở bên trái.' },
    { id: '3x3-oll-30', name: 'OLL 30 (Anti-Spotted)', group: 'Awkward', seq: "F R' F R2 U' R' U' R U R' F2", desc: 'Đối xứng của OLL 29.' },
    { id: '3x3-oll-41', name: 'OLL 41 (Awkward 1)', group: 'Awkward', seq: "R U R' U R U2 R' F R U R' U' F'", desc: 'Sune + F R U R\' U\' F\' (đèn pha ở sau).' },
    { id: '3x3-oll-42', name: 'OLL 42 (Awkward 2)', group: 'Awkward', seq: "R' U' R U' R' U2 R F R U R' U' F'", desc: 'Back Anti-Sune + F R U R\' U\' F\'.' },

    // P (4)
    { id: '3x3-oll-31', name: 'OLL 31 (Couch)', group: 'P', seq: "R' U' F U R U' R' F' R", desc: 'Chữ P bên phải không có thanh 3 ô.' },
    { id: '3x3-oll-32', name: 'OLL 32 (Anti-Couch)', group: 'P', seq: "S R U R' U' R' F R f'", desc: 'Chữ P bên trái không có thanh 3 ô.' },
    { id: '3x3-oll-43', name: 'OLL 43 (Anti-P)', group: 'P', seq: "R' U' F' U F R", desc: 'Chữ P bên trái có thanh 3 ô vàng ở mặt bên.' },
    { id: '3x3-oll-44', name: 'OLL 44 (P-Shape)', group: 'P', seq: "f R U R' U' f'", desc: 'Chữ P cơ bản có thanh 3 ô vàng ở bên trái.' },

    // T (2)
    { id: '3x3-oll-33', name: 'OLL 33 (Tying Shoelaces)', group: 'T', seq: "R U R' U' R' F R F'", desc: 'Chữ T không có thanh 3 ô (Sexy + Sledgehammer).' },
    { id: '3x3-oll-45', name: 'OLL 45 (Suit Up)', group: 'T', seq: "F R U R' U' F'", desc: 'Chữ T kinh điển có thanh 3 ô bên trái.' },

    // C (2)
    { id: '3x3-oll-34', name: 'OLL 34 (City)', group: 'C', seq: "R U R2 U' R' F R U R U' F'", desc: 'Chữ C kèm 2 đèn pha ở trước/sau.' },
    { id: '3x3-oll-46', name: 'OLL 46 (Seein\' Headlights)', group: 'C', seq: "R' U' R' F R F' U R", desc: 'Chữ C kèm đèn pha ở mặt bên phải.' },

    // W (2)
    { id: '3x3-oll-36', name: 'OLL 36 (Sea Mew)', group: 'W', seq: "L' U' L U' L' U L U L F' L' F", desc: 'Chữ W hướng về góc sau trái.' },
    { id: '3x3-oll-38', name: 'OLL 38 (Mario)', group: 'W', seq: "R U R' U R U' R' U' R' F R F'", desc: 'Chữ W hướng về góc sau phải.' },

    // Big lightning / Z (2)
    { id: '3x3-oll-39', name: 'OLL 39 (Big Lightning / Z1)', group: 'Big lightning', seq: "L F' L' U' L U F U' L'", desc: 'Tia chớp lớn / chữ Z1 có thanh 3 ô ở trước.' },
    { id: '3x3-oll-40', name: 'OLL 40 (Anti-Big Lightning / Z2)', group: 'Big lightning', seq: "R' F R U R' U' F' U R", desc: 'Tia chớp lớn / chữ Z2 đối xứng với OLL 39.' },

    // L-shape (6)
    { id: '3x3-oll-47', name: 'OLL 47 (Anti-Breakneck)', group: 'L-shape', seq: "R' U' R' F R F' R' F R F' U R", desc: 'Chữ L nhỏ không thanh 3 ô (hai lần Sledge).' },
    { id: '3x3-oll-48', name: 'OLL 48 (Breakneck)', group: 'L-shape', seq: "F R U R' U' R U R' U' F'", desc: 'Chữ L nhỏ có đèn pha bên phải (F + 2x Sexy + F\').' },
    { id: '3x3-oll-49', name: 'OLL 49 (Right Back Squeezy)', group: 'L-shape', seq: "r U' r2 U r2 U r2 U' r", desc: 'Chữ L nhỏ có thanh 3 ô ở bên trái, 2 góc hướng về trước.' },
    { id: '3x3-oll-50', name: 'OLL 50 (Right Front Squeezy)', group: 'L-shape', seq: "r' U r2 U' r2 U' r2 U r'", desc: 'Đối xứng của OLL 49.' },
    { id: '3x3-oll-53', name: 'OLL 53 (Frying Pan)', group: 'L-shape', seq: "r' U' R U' R' U R U' R' U2 r", desc: 'Chữ L nhỏ có 2 cặp đèn pha đối diện nhau.' },
    { id: '3x3-oll-54', name: 'OLL 54 (Anti-Frying Pan)', group: 'L-shape', seq: "r U R' U R U' R' U R U2 r'", desc: 'Đối xứng của OLL 53.' },

    // Line (4)
    { id: '3x3-oll-51', name: 'OLL 51 (Bottlecap)', group: 'Line', seq: "f R U R' U' R U R' U' f'", desc: 'Đường thẳng ngang có đèn pha bên trái và 2 góc tách bên phải.' },
    { id: '3x3-oll-52', name: 'OLL 52 (Rice Cooker)', group: 'Line', seq: "R' F' U' F U' R U R' U R", desc: 'Đường thẳng dọc có thanh 3 ô bên phải.' },
    { id: '3x3-oll-55', name: 'OLL 55 (Highway)', group: 'Line', seq: "R' F R U R U' R2 F' R2 U' R' U R U R'", desc: 'Đường thẳng ngang có 2 thanh 3 ô đối diện nhau.' },
    { id: '3x3-oll-56', name: 'OLL 56 (Streetlights)', group: 'Line', seq: "r U r' U R U' R' U R U' R' r U' r'", desc: 'Đường thẳng ngang không có thanh 3 ô (2 cặp đèn pha).' }
  ];

  // Full PLL 21
  const PLL_21 = [
    { id: '3x3-pll-aa', name: 'Aa-Perm', group: 'Góc kề', seq: "x R' U R' D2 R U' R' D2 R2 x'", desc: 'Hoán vị vòng 3 góc theo chiều kim đồng hồ (giữ 1 góc cố định).' },
    { id: '3x3-pll-ab', name: 'Ab-Perm', group: 'Góc kề', seq: "x R2 D2 R U R' D2 R U' R x'", desc: 'Hoán vị vòng 3 góc ngược chiều kim đồng hồ.' },
    { id: '3x3-pll-e',  name: 'E-Perm',  group: 'Góc chéo', seq: "x' R U' R' D R U R' D' R U R' D R U' R' D' x", desc: 'Đổi chỗ 2 cặp góc đối diện (không đổi cạnh).' },
    { id: '3x3-pll-f',  name: 'F-Perm',  group: 'Góc kề', seq: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", desc: 'Có thanh 3 ô đầy đủ ở bên trái, đổi 2 góc + 2 cạnh bên phải.' },
    { id: '3x3-pll-ga', name: 'Ga-Perm', group: 'G-Perm', seq: "R2 U R' U R' U' R U' R2 D U' R' U R D'", desc: 'Đèn pha ở trái, khối 2 ô ở trước phải.' },
    { id: '3x3-pll-gb', name: 'Gb-Perm', group: 'G-Perm', seq: "R' U' R U D' R2 U R' U R U' R U' R2 D", desc: 'Ngược của Ga-Perm.' },
    { id: '3x3-pll-gc', name: 'Gc-Perm', group: 'G-Perm', seq: "R2 U' R U' R U R' U R2 D' U R U' R' D", desc: 'Đèn pha ở trái, khối 2 ô ở sau phải.' },
    { id: '3x3-pll-gd', name: 'Gd-Perm', group: 'G-Perm', seq: "R U R' U' D R2 U' R U' R' U R' U R2 D'", desc: 'Ngược của Gc-Perm.' },
    { id: '3x3-pll-h',  name: 'H-Perm',  group: 'Chỉ cạnh', seq: "M2 U M2 U2 M2 U M2", desc: 'Đổi chỗ 2 cặp cạnh đối diện nhau.' },
    { id: '3x3-pll-ja', name: 'Ja-Perm', group: 'Góc kề', seq: "x R2 F R F' R U2 r' U r U2 x'", desc: 'Thanh 3 ô ở trái, khối 2 ô ở trước phải.' },
    { id: '3x3-pll-jb', name: 'Jb-Perm', group: 'Góc kề', seq: "R U R' F' R U R' U' R' F R2 U' R' U'", desc: 'PLL rất nhanh: thanh 3 ô ở trái, đổi 2 góc + 2 cạnh phải.' },
    { id: '3x3-pll-na', name: 'Na-Perm', group: 'Góc chéo', seq: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", desc: 'Đổi 2 góc chéo và 2 cạnh đối diện (khối 2 ô hướng phải).' },
    { id: '3x3-pll-nb', name: 'Nb-Perm', group: 'Góc chéo', seq: "R' U R U' R' F' U' F R U R' F R' F' R U' R", desc: 'Đối xứng của Na-Perm (khối 2 ô hướng trái).' },
    { id: '3x3-pll-ra', name: 'Ra-Perm', group: 'Góc kề', seq: "R U' R' U' R U R D R' U' R D' R' U2 R' U'", desc: 'Đèn pha ở trái, khối 2 ô ở trước.' },
    { id: '3x3-pll-rb', name: 'Rb-Perm', group: 'Góc kề', seq: "R' U2 R U2 R' F R U R' U' R' F' R2 U'", desc: 'Đèn pha ở sau, khối 2 ô ở phải.' },
    { id: '3x3-pll-t',  name: 'T-Perm',  group: 'Góc kề', seq: "R U R' U' R' F R2 U' R' U' R U R' F'", desc: 'Công thức PLL kinh điển: đổi 2 góc phải và 2 cạnh trái-phải.' },
    { id: '3x3-pll-ua', name: 'Ua-Perm', group: 'Chỉ cạnh', seq: "M2 U M U2 M' U M2", desc: 'Hoán vị vòng 3 cạnh ngược chiều (thanh 3 ô ở sau).' },
    { id: '3x3-pll-ub', name: 'Ub-Perm', group: 'Chỉ cạnh', seq: "M2 U' M U2 M' U' M2", desc: 'Hoán vị vòng 3 cạnh thuận chiều (thanh 3 ô ở sau).' },
    { id: '3x3-pll-v',  name: 'V-Perm',  group: 'Góc chéo', seq: "R' U R' U' y R' F' R2 U' R' U R' F R F y'", desc: 'Đổi 2 góc chéo và 2 cạnh kề, có khối 2x2 ở góc trước trái.' },
    { id: '3x3-pll-y',  name: 'Y-Perm',  group: 'Góc chéo', seq: "F R U' R' U' R U R' F' R U R' U' R' F R F'", desc: 'Đổi 2 góc chéo và 2 cạnh kề nhau ở trước trái.' },
    { id: '3x3-pll-z',  name: 'Z-Perm',  group: 'Chỉ cạnh', seq: "M' U M2 U M2 U M' U2 M2 U'", desc: 'Đổi chỗ 2 cặp cạnh kề nhau theo đường chéo.' }
  ];

  // F2L 41
  const F2L_41 = [
    // Basic Inserts (1-4)
    { id: '3x3-f2l-01', name: 'F2L 1 (Cơ bản phải)', group: 'Cơ bản (1-4)', seq: "U R U' R'", desc: 'Cặp tách rời cơ bản: đưa góc và cạnh vào khe FR bằng 4 bước.' },
    { id: '3x3-f2l-02', name: 'F2L 2 (Cơ bản trước)', group: 'Cơ bản (1-4)', seq: "U' F' U F", desc: 'Cặp tách rời hướng về mặt trước (hoặc y\' U\' R\' U R).' },
    { id: '3x3-f2l-03', name: 'F2L 3 (Ghép sẵn trước)', group: 'Cơ bản (1-4)', seq: "F' U' F", desc: 'Cặp đã ghép đôi sẵn, đưa trực tiếp vào khe FR.' },
    { id: '3x3-f2l-04', name: 'F2L 4 (Ghép sẵn phải)', group: 'Cơ bản (1-4)', seq: "R U R'", desc: 'Cặp đã ghép đôi sẵn, xoay R U R\' để chèn.' },

    // Corner & Edge in U - White on side, separated (5-10)
    { id: '3x3-f2l-05', name: 'F2L 5', group: 'Tách rời trên U (5-10)', seq: "U' R U R' U2 R U' R'", desc: 'Trắng ở trước, hai màu trên khác nhau.' },
    { id: '3x3-f2l-06', name: 'F2L 6', group: 'Tách rời trên U (5-10)', seq: "U F' U' F U2 F' U F", desc: 'Trắng ở phải, đối xứng của F2L 5.' },
    { id: '3x3-f2l-07', name: 'F2L 7', group: 'Tách rời trên U (5-10)', seq: "U' R U2 R' U2 R U' R'", desc: 'Trắng ở trước, hai màu trên giống nhau (tách xa).' },
    { id: '3x3-f2l-08', name: 'F2L 8', group: 'Tách rời trên U (5-10)', seq: "U F' U2 F U2 F' U F", desc: 'Trắng ở phải, đối xứng của F2L 7.' },
    { id: '3x3-f2l-09', name: 'F2L 9', group: 'Tách rời trên U (5-10)', seq: "U' R U' R' U F' U' F", desc: 'Trắng ở trước, cạnh ở vị trí đối, khác màu trên.' },
    { id: '3x3-f2l-10', name: 'F2L 10', group: 'Tách rời trên U (5-10)', seq: "U' R U R' U R U R'", desc: 'Trắng ở phải, hai màu trên giống nhau.' },

    // Connected in U (11-16)
    { id: '3x3-f2l-11', name: 'F2L 11', group: 'Dính liền trên U (11-16)', seq: "U' R U2 R' U F' U' F", desc: 'Góc và cạnh dính nhau nhưng lệch hướng.' },
    { id: '3x3-f2l-12', name: 'F2L 12', group: 'Dính liền trên U (11-16)', seq: "R U' R' U R U' R' U2 R U' R'", desc: 'Trắng ở trước, dính cạnh cùng màu nhưng sai phía.' },
    { id: '3x3-f2l-13', name: 'F2L 13', group: 'Dính liền trên U (11-16)', seq: "U F' U F U' F' U' F", desc: 'Đối xứng của F2L 14 qua mặt trước.' },
    { id: '3x3-f2l-14', name: 'F2L 14', group: 'Dính liền trên U (11-16)', seq: "U' R U' R' U R U R'", desc: 'Tách cặp dính sai hướng rồi chèn bằng R U R\'.' },
    { id: '3x3-f2l-15', name: 'F2L 15', group: 'Dính liền trên U (11-16)', seq: "R U R' U2 R U' R' U R U' R'", desc: 'Cặp dính ngược hướng, giải không cần đảo khối.' },
    { id: '3x3-f2l-16', name: 'F2L 16', group: 'Dính liền trên U (11-16)', seq: "R U' R' U2 F' U' F", desc: 'Trắng ở phải, cạnh dính ở mặt trước — rất nhanh.' },

    // White facing Up (17-24)
    { id: '3x3-f2l-17', name: 'F2L 17', group: 'Trắng hướng lên (17-24)', seq: "R U2 R' U' R U R'", desc: 'Trắng hướng lên trên, cạnh ở UF khớp mặt trước.' },
    { id: '3x3-f2l-18', name: 'F2L 18', group: 'Trắng hướng lên (17-24)', seq: "F' U2 F U F' U' F", desc: 'Trắng hướng lên trên, cạnh ở UR khớp mặt phải.' },
    { id: '3x3-f2l-19', name: 'F2L 19', group: 'Trắng hướng lên (17-24)', seq: "U R U2 R' U R U' R'", desc: 'Trắng hướng lên trên, đưa cạnh về mặt bên rồi ghép.' },
    { id: '3x3-f2l-20', name: 'F2L 20', group: 'Trắng hướng lên (17-24)', seq: "U' F' U2 F U' F' U F", desc: 'Đối xứng của F2L 19.' },
    { id: '3x3-f2l-21', name: 'F2L 21', group: 'Trắng hướng lên (17-24)', seq: "U2 R U R' U R U' R'", desc: 'Trắng hướng lên trên, cạnh ở vị trí đối.' },
    { id: '3x3-f2l-22', name: 'F2L 22', group: 'Trắng hướng lên (17-24)', seq: "U2 F' U' F U' F' U F", desc: 'Đối xứng của F2L 21.' },
    { id: '3x3-f2l-23', name: 'F2L 23', group: 'Trắng hướng lên (17-24)', seq: "U R U' R' U' R U' R' U R U' R'", desc: 'Cặp dính nhau với mặt trắng hướng lên trên.' },
    { id: '3x3-f2l-24', name: 'F2L 24', group: 'Trắng hướng lên (17-24)', seq: "F U R U' R' F' R U' R'", desc: 'Cặp dính nhau với mặt trắng hướng lên (đối xứng 23).' },

    // Corner in slot, Edge in U (25-30)
    { id: '3x3-f2l-25', name: 'F2L 25', group: 'Góc trong khe (25-30)', seq: "R' F' R U R U' R' F", desc: 'Góc ở trong khe (đúng hướng), cạnh trên U — không đảo khối.' },
    { id: '3x3-f2l-26', name: 'F2L 26', group: 'Góc trong khe (25-30)', seq: "U R U' R' F' U' F", desc: 'Góc ở trong khe (đúng hướng), cạnh trên U màu xanh.' },
    { id: '3x3-f2l-27', name: 'F2L 27', group: 'Góc trong khe (25-30)', seq: "R U' R' U R U' R'", desc: 'Góc lật sai hướng (trắng quay phải), cạnh trên U.' },
    { id: '3x3-f2l-28', name: 'F2L 28', group: 'Góc trong khe (25-30)', seq: "R U R' U' F R' F' R", desc: 'Góc lật sai hướng (trắng quay trước), cạnh trên U.' },
    { id: '3x3-f2l-29', name: 'F2L 29', group: 'Góc trong khe (25-30)', seq: "R' F R F' R' F R F'", desc: 'Góc lật sai (trắng quay phải), cạnh khớp mặt trước.' },
    { id: '3x3-f2l-30', name: 'F2L 30', group: 'Góc trong khe (25-30)', seq: "R U R' U' R U R'", desc: 'Góc lật sai (trắng quay trước), cạnh ở vị trí chuẩn.' },

    // Edge in slot, Corner in U (31-36)
    { id: '3x3-f2l-31', name: 'F2L 31', group: 'Cạnh trong khe (31-36)', seq: "U' R' F R F' R U' R'", desc: 'Cạnh trong khe (lật ngược), góc trắng hướng lên.' },
    { id: '3x3-f2l-32', name: 'F2L 32', group: 'Cạnh trong khe (31-36)', seq: "R U R' U' R U R' U' R U R'", desc: 'Cạnh trong khe (đúng hướng), góc trắng hướng lên (3x Sexy).' },
    { id: '3x3-f2l-33', name: 'F2L 33', group: 'Cạnh trong khe (31-36)', seq: "U' R U' R' U2 R U' R'", desc: 'Cạnh đúng hướng trong khe, góc trắng quay trước.' },
    { id: '3x3-f2l-34', name: 'F2L 34', group: 'Cạnh trong khe (31-36)', seq: "U R U R' U2 R U R'", desc: 'Cạnh đúng hướng trong khe, góc trắng quay phải.' },
    { id: '3x3-f2l-35', name: 'F2L 35', group: 'Cạnh trong khe (31-36)', seq: "U' R U R' U F' U' F", desc: 'Cạnh lật ngược trong khe, góc trắng quay trước.' },
    { id: '3x3-f2l-36', name: 'F2L 36', group: 'Cạnh trong khe (31-36)', seq: "U F' U' F U' R U R'", desc: 'Cạnh lật ngược trong khe, góc trắng quay phải.' },

    // Both in slot (37-41)
    { id: '3x3-f2l-37', name: 'F2L 37', group: 'Cả 2 trong khe (37-41)', seq: "R U' R' U2 F' U F U' F' U' F", desc: 'Góc đúng hướng, cạnh bị lật ngược tại chỗ trong khe.' },
    { id: '3x3-f2l-38', name: 'F2L 38', group: 'Cả 2 trong khe (37-41)', seq: "R U R' U' R U2 R' U' R U R'", desc: 'Cạnh đúng, góc xoắn sai (trắng quay phải) trong khe.' },
    { id: '3x3-f2l-39', name: 'F2L 39', group: 'Cả 2 trong khe (37-41)', seq: "R U' R' U R U2 R' U R U' R'", desc: 'Cạnh đúng, góc xoắn sai (trắng quay trước) trong khe.' },
    { id: '3x3-f2l-40', name: 'F2L 40', group: 'Cả 2 trong khe (37-41)', seq: "R U' R' F' U2 F R U' R'", desc: 'Cả góc và cạnh đều sai hướng trong khe (trắng quay phải).' },
    { id: '3x3-f2l-41', name: 'F2L 41', group: 'Cả 2 trong khe (37-41)', seq: "R U R' U' R U' R' U2 F' U' F", desc: 'Cả góc và cạnh đều sai hướng trong khe (trắng quay trước).' }
  ];

  // Beginner LBL (3x3)
  const LBL_3X3 = [
    { id: '3x3-lbl-1', name: '1. Sexy Move (Góc tầng 1)', group: 'Tầng 1', seq: "R U R' U'", desc: 'Lặp lại 1–5 lần để đưa góc trắng từ tầng trên xuống đúng vị trí tầng 1.', svgType: 'f2l' },
    { id: '3x3-lbl-2', name: '2. Đưa cạnh tầng 2 sang phải', group: 'Tầng 2', seq: "U R U' R' U' F' U F", desc: 'Chuyển viên cạnh từ vị trí UF xuống khe bên phải FR.', svgType: 'f2l' },
    { id: '3x3-lbl-3', name: '3. Đưa cạnh tầng 2 sang trái', group: 'Tầng 2', seq: "U' L' U L U F U' F'", desc: 'Chuyển viên cạnh từ vị trí UF xuống khe bên trái FL.', svgType: 'oll' },
    { id: '3x3-lbl-4', name: '4. Tạo dấu cộng vàng (FRUR\'U\'F\')', group: 'Tầng 3', seq: "F R U R' U' F'", desc: 'Biến vạch ngang thành dấu cộng vàng (hoặc chữ L -> vạch -> cộng).', svgType: 'oll' },
    { id: '3x3-lbl-5', name: '5. Sune (Đổi cạnh chữ thập)', group: 'Tầng 3', seq: "R U R' U R U2 R'", desc: 'Hoán vị 3 cạnh dấu cộng vàng cho khớp màu tâm bên.', svgType: 'oll' },
    { id: '3x3-lbl-6', name: '6. Niklas (Định vị 3 góc)', group: 'Tầng 3', seq: "U R U' L' U R' U' L", desc: 'Đưa 4 góc tầng 3 về đúng vị trí màu trước khi lật.', svgType: 'pll' },
    { id: '3x3-lbl-7', name: '7. Lật góc cuối (R\' D\' R D)', group: 'Tầng 3', seq: "R' D' R D R' D' R D", desc: 'Lặp lại cho tới khi mặt vàng của góc quay lên trên rồi chỉ xoay U để lấy góc tiếp theo.', svgType: 'oll' }
  ];

  // 2-Look OLL (10)
  const OLL_2LOOK = [
    { id: '3x3-2oll-dot',  name: 'EO 1: Chấm tâm (Dot)', group: 'Bước 1 — Lật cạnh', seq: "F R U R' U' F' f R U R' U' f'", desc: 'Không có cạnh vàng nào ở mặt trên.' },
    { id: '3x3-2oll-line', name: 'EO 2: Đường thẳng (Line)', group: 'Bước 1 — Lật cạnh', seq: "F R U R' U' F'", desc: 'Đặt đường thẳng nằm ngang rồi xoay F (R U R\' U\') F\'.' },
    { id: '3x3-2oll-l',    name: 'EO 3: Chữ L (L-Shape)', group: 'Bước 1 — Lật cạnh', seq: "f R U R' U' f'", desc: 'Đặt chữ L ở góc trên trái (9 giờ) rồi xoay f (R U R\' U\') f\'.' },
    { id: '3x3-2oll-sune', name: 'OCLL 1: Sune', group: 'Bước 2 — Lật góc', seq: "R U R' U R U2 R'", desc: '1 góc vàng hướng lên (UFL) + ô vàng nhìn về mặt trước phải.' },
    { id: '3x3-2oll-asune',name: 'OCLL 2: Anti-Sune', group: 'Bước 2 — Lật góc', seq: "R U2 R' U' R U' R'", desc: '1 góc vàng hướng lên (UBR) + ô vàng nhìn về bên phải.' },
    { id: '3x3-2oll-h',    name: 'OCLL 3: Chữ H', group: 'Bước 2 — Lật góc', seq: "R U2 R' U' R U R' U' R U' R'", desc: '2 cặp đèn pha đối diện nhau.' },
    { id: '3x3-2oll-pi',   name: 'OCLL 4: Pi', group: 'Bước 2 — Lật góc', seq: "R U2 R2 U' R2 U' R2 U2 R", desc: '1 đèn pha bên trái, 2 góc bên phải quay ra trước/sau.' },
    { id: '3x3-2oll-u',    name: 'OCLL 5: Chữ U (Headlights)', group: 'Bước 2 — Lật góc', seq: "R2 D' R U2 R' D R U2 R", desc: '2 góc trước quay vàng ra phía trước (đèn pha).' },
    { id: '3x3-2oll-t',    name: 'OCLL 6: Chữ T (Chameleon)', group: 'Bước 2 — Lật góc', seq: "r U R' U' r' F R F'", desc: '2 góc trước quay vàng sang 2 bên trái-phải.' },
    { id: '3x3-2oll-l2',   name: 'OCLL 7: Chữ L (Bowtie)', group: 'Bước 2 — Lật góc', seq: "F' r U R' U' r' F R", desc: '2 góc chéo nhau hướng vàng lên trên.' }
  ];

  // 2-Look PLL (6)
  const PLL_2LOOK = [
    { id: '3x3-2pll-t',  name: 'CP 1: Đổi 2 góc kề (T-Perm)', group: 'Bước 1 — Đổi góc', seq: "R U R' U' R' F R2 U' R' U' R U R' F'", desc: 'Đặt cặp đèn pha (2 góc cùng màu) ở bên trái.' },
    { id: '3x3-2pll-y',  name: 'CP 2: Đổi 2 góc chéo (Y-Perm)', group: 'Bước 1 — Đổi góc', seq: "F R U' R' U' R U R' F' R U R' U' R' F R F'", desc: 'Không có cặp đèn pha nào — hoán vị chéo.' },
    { id: '3x3-2pll-ua', name: 'EP 1: Ua-Perm (3 cạnh ngược)', group: 'Bước 2 — Đổi cạnh', seq: "M2 U M U2 M' U M2", desc: 'Đặt mặt đã giải ở phía sau, 3 cạnh xoay ngược chiều.' },
    { id: '3x3-2pll-ub', name: 'EP 2: Ub-Perm (3 cạnh thuận)', group: 'Bước 2 — Đổi cạnh', seq: "M2 U' M U2 M' U' M2", desc: 'Đặt mặt đã giải ở phía sau, 3 cạnh xoay thuận chiều.' },
    { id: '3x3-2pll-h',  name: 'EP 3: H-Perm (Đổi cạnh đối)', group: 'Bước 2 — Đổi cạnh', seq: "M2 U M2 U2 M2 U M2", desc: 'Đổi chỗ 2 cặp cạnh đối diện nhau.' },
    { id: '3x3-2pll-z',  name: 'EP 4: Z-Perm (Đổi cạnh kề)', group: 'Bước 2 — Đổi cạnh', seq: "M' U M2 U M2 U M' U2 M2 U'", desc: 'Đổi chỗ 2 cặp cạnh kề nhau (UF<->UR và UB<->UL).' }
  ];

  // 2x2 Ortega OLL (7)
  const ORTEGA_OLL = [
    { id: '2x2-oll-sune',  name: 'Sune', group: 'Ortega OLL', seq: "R U R' U R U2 R'", desc: '1 góc vàng hướng lên ở UFL.' },
    { id: '2x2-oll-asune', name: 'Anti-Sune', group: 'Ortega OLL', seq: "R U2 R' U' R U' R'", desc: '1 góc vàng hướng lên ở UBR.' },
    { id: '2x2-oll-h',     name: 'H', group: 'Ortega OLL', seq: "R2 U2 R U2 R2", desc: '2 cặp đối diện, rất ngắn chỉ 5 bước cho 2x2!' },
    { id: '2x2-oll-pi',    name: 'Pi', group: 'Ortega OLL', seq: "F R U R' U' R U R' U' F'", desc: '1 cặp đèn pha bên trái, 2 góc bên phải tách ra.' },
    { id: '2x2-oll-u',     name: 'U (Headlights)', group: 'Ortega OLL', seq: "F R U R' U' F'", desc: '2 góc trước hướng vàng ra trước (6 bước!).' },
    { id: '2x2-oll-t',     name: 'T (Chameleon)', group: 'Ortega OLL', seq: "R U R' U' R' F R F'", desc: '2 góc phải hướng vàng sang trước và sau.' },
    { id: '2x2-oll-l',     name: 'L (Bowtie)', group: 'Ortega OLL', seq: "F R' F' R U R U' R'", desc: '2 góc đối chéo hướng vàng lên trên.' }
  ];

  // 2x2 Ortega PBL (5)
  const ORTEGA_PBL = [
    { id: '2x2-pbl-adj-adj',  name: 'PBL 1: Adj / Adj (2 thanh kề)', group: 'Ortega PBL', seq: "R2 U' B2 U2 R2 U' R2", desc: 'Cả 2 tầng đều có thanh 2 màu cùng phía — đặt cả 2 thanh ở mặt trước.', svgKind: 'adj-adj' },
    { id: '2x2-pbl-adj-diag', name: 'PBL 2: Adj / Diag', group: 'Ortega PBL', seq: "R U' R F2 R' U R'", desc: 'Tầng trên có thanh ở trước, tầng dưới đổi chéo.', svgKind: 'adj-diag' },
    { id: '2x2-pbl-diag-diag',name: 'PBL 3: Diag / Diag (3 bước)', group: 'Ortega PBL', seq: "R2 F2 R2", desc: 'Cả 2 tầng đều cần đổi góc chéo — chỉ 3 bước!', svgKind: 'diag-diag' },
    { id: '2x2-pbl-t',        name: 'PBL 4: Adj / Đã giải (T-Perm)', group: 'Ortega PBL', seq: "R U R' U' R' F R2 U' R' U' R U R' F'", desc: 'Tầng dưới đã xong, tầng trên có 1 thanh bên trái.', svgKind: 'adj-solved' },
    { id: '2x2-pbl-y',        name: 'PBL 5: Diag / Đã giải (Y-Perm)', group: 'Ortega PBL', seq: "F R U' R' U' R U R' F' R U R' U' R' F R F'", desc: 'Tầng dưới đã xong, tầng trên đổi góc chéo.', svgKind: 'diag-solved' }
  ];

  // 2x2 CLL (40 cases across 7 subsets)
  const CLL_2X2 = [
    // H (4)
    { id: '2x2-cll-h1', name: 'CLL H-1', group: 'H (4)', seq: "R2 U2 R U2 R2", desc: 'H cùng màu trái-phải và trước-sau.' },
    { id: '2x2-cll-h2', name: 'CLL H-2', group: 'H (4)', seq: "F R2 U' R2 U' R2 U R2 F'", desc: 'H có thanh đối diện và 2 màu đối chéo.' },
    { id: '2x2-cll-h3', name: 'CLL H-3', group: 'H (4)', seq: "R U R' U R U L' U R' U' L", desc: 'H có thanh bên trái và đối ở phải.' },
    { id: '2x2-cll-h4', name: 'CLL H-4', group: 'H (4)', seq: "F R U R' U' R U R' U' R U R' U' F'", desc: 'H dạng đối chéo kép (3x Sexy).' },

    // Pi (6)
    { id: '2x2-cll-pi1', name: 'CLL Pi-1', group: 'Pi (6)', seq: "F R U R' U' R U R' U' F'", desc: 'Pi cơ bản: 2 thanh đối nhau bên trái/phải.' },
    { id: '2x2-cll-pi2', name: 'CLL Pi-2', group: 'Pi (6)', seq: "F R' F' R U2 R U' R' U R U2 R'", desc: 'Pi với thanh dọc trái và màu đối góc.' },
    { id: '2x2-cll-pi3', name: 'CLL Pi-3', group: 'Pi (6)', seq: "R' F2 R U2 R U' R' F", desc: 'Pi ngắn 8 bước.' },
    { id: '2x2-cll-pi4', name: 'CLL Pi-4', group: 'Pi (6)', seq: "R U2 R' U' R U R' U2 R' F R F'", desc: 'Pi dạng Anti-Sune + Sledgehammer.' },
    { id: '2x2-cll-pi5', name: 'CLL Pi-5', group: 'Pi (6)', seq: "R U' R' F R' F R U R' F R", desc: 'Pi hoán vị chéo bên phải.' },
    { id: '2x2-cll-pi6', name: 'CLL Pi-6', group: 'Pi (6)', seq: "R U2 R2 U' R2 U' R2 U2 R", desc: 'Pi chuẩn (giống 3x3 OLL 22).' },

    // U (6)
    { id: '2x2-cll-u1', name: 'CLL U-1', group: 'U (6)', seq: "F R U R' U' F'", desc: 'U cơ bản (6 bước).' },
    { id: '2x2-cll-u2', name: 'CLL U-2', group: 'U (6)', seq: "R2 F2 R U R' F R2 U2 R' U' R", desc: 'U với cặp đèn pha trước và sau đối nhau.' },
    { id: '2x2-cll-u3', name: 'CLL U-3', group: 'U (6)', seq: "R' U R' F R F' R U2 R' U R", desc: 'U có thanh ngang mặt sau.' },
    { id: '2x2-cll-u4', name: 'CLL U-4', group: 'U (6)', seq: "F R' F' R U' R U' R' U2 R U' R'", desc: 'U hoán vị chéo trước-sau.' },
    { id: '2x2-cll-u5', name: 'CLL U-5', group: 'U (6)', seq: "R U' R2 F R F' R U R' U' R U R'", desc: 'U dạng đối xứng phải.' },
    { id: '2x2-cll-u6', name: 'CLL U-6', group: 'U (6)', seq: "R2 D' R U2 R' D R U2 R", desc: 'U với thanh ở bên dưới đèn pha.' },

    // T (6)
    { id: '2x2-cll-t1', name: 'CLL T-1', group: 'T (6)', seq: "R U R' U' R' F R F'", desc: 'T cơ bản (Sexy + Sledge).' },
    { id: '2x2-cll-t2', name: 'CLL T-2', group: 'T (6)', seq: "L' U' L U L F' L' F", desc: 'T đối xứng tay trái.' },
    { id: '2x2-cll-t3', name: 'CLL T-3', group: 'T (6)', seq: "R' U R U2 R2 F' R U' R' F2 R2", desc: 'T có cặp đối màu trên mặt trên.' },
    { id: '2x2-cll-t4', name: 'CLL T-4', group: 'T (6)', seq: "F R U R' U' R U' R' U' R U R' F'", desc: 'T dạng chéo trước.' },
    { id: '2x2-cll-t5', name: 'CLL T-5', group: 'T (6)', seq: "R' U R2 D R' U' R D' R2 U' R", desc: 'T sử dụng bước D (commutator).' },
    { id: '2x2-cll-t6', name: 'CLL T-6', group: 'T (6)', seq: "F U' R U2 R' U' F2 R U R'", desc: 'T có thanh dọc bên phải.' },

    // L (6)
    { id: '2x2-cll-l1', name: 'CLL L-1', group: 'L (6)', seq: "F R' F' R U R U' R'", desc: 'L cơ bản (8 bước).' },
    { id: '2x2-cll-l2', name: 'CLL L-2', group: 'L (6)', seq: "F' L F L' U' L' U L", desc: 'L đối xứng tay trái.' },
    { id: '2x2-cll-l3', name: 'CLL L-3', group: 'L (6)', seq: "R U2 R' F' R U2 R' U R' F2 R", desc: 'L với 2 góc vàng chéo, không có thanh.' },
    { id: '2x2-cll-l4', name: 'CLL L-4', group: 'L (6)', seq: "R U2 R2 F2 R U R' F2 R F'", desc: 'L có thanh ở mặt sau.' },
    { id: '2x2-cll-l5', name: 'CLL L-5', group: 'L (6)', seq: "R' U R' U2 R U' R' U R U' R2", desc: 'L thuần R-U (2-gen).' },
    { id: '2x2-cll-l6', name: 'CLL L-6', group: 'L (6)', seq: "R U2 R' U' R U R' U' R U R' U' R U' R'", desc: 'L dạng 2-gen dài.' },

    // Sune (6)
    { id: '2x2-cll-s1', name: 'CLL Sune-1', group: 'Sune (6)', seq: "R U R' U R U2 R'", desc: 'Sune cơ bản.' },
    { id: '2x2-cll-s2', name: 'CLL Sune-2', group: 'Sune (6)', seq: "L' U2 L U2 L F' L' F", desc: 'Sune có thanh bên trái.' },
    { id: '2x2-cll-s3', name: 'CLL Sune-3', group: 'Sune (6)', seq: "F R' F' R U2 R U2 R'", desc: 'Sune có thanh mặt sau.' },
    { id: '2x2-cll-s4', name: 'CLL Sune-4', group: 'Sune (6)', seq: "R U R' U' R' F R F' R U R' U R U2 R'", desc: 'Sune + T-CLL kết hợp.' },
    { id: '2x2-cll-s5', name: 'CLL Sune-5', group: 'Sune (6)', seq: "R U' R' F R' F' R", desc: 'Sune rất ngắn 7 bước (khối đối xứng).' },
    { id: '2x2-cll-s6', name: 'CLL Sune-6', group: 'Sune (6)', seq: "R U R' U R' F R F' R U2 R'", desc: 'Sune đổi 2 góc bên phải.' },

    // Anti-Sune (6)
    { id: '2x2-cll-as1', name: 'CLL Anti-Sune-1', group: 'Anti-Sune (6)', seq: "R U2 R' U' R U' R'", desc: 'Anti-Sune cơ bản.' },
    { id: '2x2-cll-as2', name: 'CLL Anti-Sune-2', group: 'Anti-Sune (6)', seq: "R' F R F' R U R'", desc: 'Anti-Sune rất ngắn 7 bước.' },
    { id: '2x2-cll-as3', name: 'CLL Anti-Sune-3', group: 'Anti-Sune (6)', seq: "R U2 R' U2 R' F R F'", desc: 'Anti-Sune có thanh mặt trước.' },
    { id: '2x2-cll-as4', name: 'CLL Anti-Sune-4', group: 'Anti-Sune (6)', seq: "F' L F L' U2 L' U2 L", desc: 'Anti-Sune có thanh mặt phải.' },
    { id: '2x2-cll-as5', name: 'CLL Anti-Sune-5', group: 'Anti-Sune (6)', seq: "R' U' R U' R' U R' F R F' U R", desc: 'Anti-Sune hoán vị chéo.' },
    { id: '2x2-cll-as6', name: 'CLL Anti-Sune-6', group: 'Anti-Sune (6)', seq: "R U2 R' U' R U' R' F R' F' R U R U' R'", desc: 'Anti-Sune hoán vị kề.' }
  ];

  // 4x4
  const ALGS_4X4 = [
    { id: '4x4-oll-p1', name: 'OLL Parity (Chuẩn)', group: 'OLL Parity', set: 'oll-parity', seq: "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'", desc: 'Lật ngược 1 cặp cạnh duy nhất ở mặt trước UF khi OLL có số cạnh lẻ.', svgKind: 'oll-parity' },
    { id: '4x4-oll-p2', name: 'OLL Parity (Pure / Lucas)', group: 'OLL Parity', set: 'oll-parity', seq: "Rw2 B2 U2 Lw U2 Rw' U2 Rw U2 F2 Rw F2 Lw' B2 Rw2", desc: 'Phiên bản Pure OLL Parity không làm xáo trộn các góc tầng trên.', svgKind: 'oll-parity' },
    { id: '4x4-pll-p1', name: 'PLL Parity (Đối diện)', group: 'PLL Parity', set: 'pll-parity', seq: "Rw2 R2 U2 Rw2 R2 Uw2 Rw2 R2 Uw2", desc: 'Hoán vị 2 cặp cạnh đối diện UF <-> UB trên tầng trên.', svgKind: 'pll-parity' },
    { id: '4x4-pll-p2', name: 'PLL Parity (Kề nhau)', group: 'PLL Parity', set: 'pll-parity', seq: "R U R' U' Rw2 R2 U2 Rw2 R2 Uw2 Rw2 R2 Uw2 U' R U' R'", desc: 'Đưa 2 cặp cạnh kề về đối diện, đổi chỗ rồi trả lại.', svgKind: 'pll-adj' },
    { id: '4x4-ep-1',   name: 'Đảo 1 cặp cạnh (Flipping Alg)', group: 'Edge Pairing', set: 'edge-pairing', seq: "R U R' F R' F' R", desc: 'Lật ngược cặp cạnh ở vị trí FR trước khi trả tầng giữa Uw.', svgKind: 'edge-pair' },
    { id: '4x4-ep-2',   name: 'Ghép 2 cạnh cuối (L2E)', group: 'Edge Pairing', set: 'edge-pairing', seq: "Uw' R U R' F R' F' R Uw", desc: 'Slice-Flip-Slice: ghép hoàn chỉnh 2 cặp cạnh cuối cùng (Last 2 Edges).', svgKind: 'edge-pair' },
    { id: '4x4-ep-3',   name: 'Ghép cạnh tầng dưới (Dw)', group: 'Edge Pairing', set: 'edge-pairing', seq: "Dw R F' U R' F Dw'", desc: 'Biến thể ghép cặp cạnh bằng tầng Dw.', svgKind: 'edge-pair' }
  ];

  // Pyraminx
  const ALGS_PYRA = [
    { id: 'pyra-1', name: 'Sledgehammer', group: 'Cơ bản', set: 'l4e', seq: "R' L R L'", desc: 'Lật 2 cạnh mặt trước hoặc đưa cạnh vào tầng đáy.', svgKind: 'flip' },
    { id: 'pyra-2', name: 'Hedge Slammer', group: 'Cơ bản', set: 'l4e', seq: "L R' L' R", desc: 'Ngược lại của Sledgehammer.', svgKind: 'flip' },
    { id: 'pyra-3', name: '3-Edge Cycle (CW)', group: 'Top-First / L3E', set: 'l4e', seq: "R U R' U R U R'", desc: 'Xoay vòng 3 cạnh tầng trên theo chiều kim đồng hồ.', svgKind: 'cycle' },
    { id: 'pyra-4', name: '3-Edge Cycle (CCW)', group: 'Top-First / L3E', set: 'l4e', seq: "R U' R' U' R U' R'", desc: 'Xoay vòng 3 cạnh tầng trên ngược chiều kim đồng hồ.', svgKind: 'cycle' },
    { id: 'pyra-5', name: 'Lật 2 cạnh tại chỗ (2-Flip)', group: 'Top-First / L3E', set: 'l4e', seq: "R' L R L' U L' U' L", desc: 'Lật ngược 2 viên cạnh trên mặt trước-trên mà giữ nguyên vị trí.', svgKind: 'flip' },
    { id: 'pyra-6', name: 'L4E: Chèn cạnh phải + lật', group: 'L4E', set: 'l4e', seq: "L' U' L U' R U R'", desc: 'Đưa cạnh từ tầng trên xuống khe đáy kết hợp giải L4E.', svgKind: 'l4e' },
    { id: 'pyra-7', name: 'L4E: Chèn cạnh trái + lật', group: 'L4E', set: 'l4e', seq: "R U R' U L' U' L", desc: 'Đối xứng của trường hợp L4E chèn cạnh phải.', svgKind: 'l4e' }
  ];

  // Skewb
  const ALGS_SKEWB = [
    { id: 'skewb-1', name: 'Sledgehammer', group: 'Cơ bản', set: 'basics', seq: "R' L R L'", desc: 'Công thức xương sống của Skewb: hoán vị 4 tâm và xoay góc.', svgKind: 'sledge' },
    { id: 'skewb-2', name: 'Hedge Slammer', group: 'Cơ bản', set: 'basics', seq: "L R' L' R", desc: 'Đảo ngược của Sledgehammer.', svgKind: 'sledge' },
    { id: 'skewb-3', name: 'U-Perm (3 Tâm)', group: 'Hoán vị tâm', set: 'basics', seq: "R' L R L' U R' L R L' U'", desc: 'Hoán vị vòng 3 mặt tâm bằng 2 lần Sledgehammer.', svgKind: 'u' },
    { id: 'skewb-4', name: 'Z-Perm (2 cặp tâm kề)', group: 'Hoán vị tâm', set: 'basics', seq: "R' L R L' B' L R' L' R B", desc: 'Đổi chỗ 2 cặp tâm kề nhau (Sledge + B\' + Hedge + B).', svgKind: 'z' },
    { id: 'skewb-5', name: 'H-Perm (2 cặp tâm đối)', group: 'Hoán vị tâm', set: 'basics', seq: "R' L R L' R' L R L' U R' L R L' R' L R L' U'", desc: 'Hoán vị 2 cặp tâm đối diện bằng tổ hợp Double Sledge.', svgKind: 'h' }
  ];

  // Mirror
  const ALGS_MIRROR = [
    { id: 'mirror-1', name: 'Nhận diện Cross theo độ dày', group: 'Mirror 3x3', set: 'mirror3', seq: "F R U R' U' F'", desc: 'Bắt đầu với mặt mỏng nhất (hoặc dày nhất) làm đáy để các viên cạnh dễ phân biệt bằng mắt.', previewPuzzle: 'mirror', is2x2: false },
    { id: 'mirror-2', name: 'F2L Mirror: Căn phẳng mặt bên', group: 'Mirror 3x3', set: 'mirror3', seq: "U R U' R' U' F' U F", desc: 'Thay vì so màu, hãy sờ/nhìn xem 2 khối có phẳng khít với mặt tâm hay không.', previewPuzzle: 'mirror', is2x2: false },
    { id: 'mirror-3', name: 'OLL Mirror: Sune căn độ cao', group: 'Mirror 3x3', set: 'mirror3', seq: "R U R' U R U2 R'", desc: 'Xoay các góc tầng cuối cho đến khi toàn bộ mặt trên tạo thành mặt phẳng đều.', previewPuzzle: 'mirror', is2x2: false },
    { id: 'mirror-4', name: 'PLL Mirror: T-Perm hoán vị kích thước', group: 'Mirror 3x3', set: 'mirror3', seq: "R U R' U' R' F R2 U' R' U' R U R' F'", desc: 'Tìm 2 góc có chiều cao bằng nhau ở bên trái làm mốc rồi chạy T-Perm.', previewPuzzle: 'mirror', is2x2: false },
    { id: 'mirror2-1', name: 'Mirror 2x2: Chọn mặt mỏng làm đáy', group: 'Mirror 2x2', set: 'mirror2', seq: "R U R' U'", desc: 'Tìm 4 khối nhỏ nhất (mỏng nhất) ghép thành mặt đáy phẳng bằng Sexy Move.', previewPuzzle: 'mirror2', is2x2: true },
    { id: 'mirror2-2', name: 'Mirror 2x2: Ortega OLL (U)', group: 'Mirror 2x2', set: 'mirror2', seq: "F R U R' U' F'", desc: 'Làm phẳng toàn bộ mặt trên dựa vào góc phẳng/nhô của các khối.', previewPuzzle: 'mirror2', is2x2: true },
    { id: 'mirror2-3', name: 'Mirror 2x2: Ortega PBL (Adj/Adj)', group: 'Mirror 2x2', set: 'mirror2', seq: "R2 U' B2 U2 R2 U' R2", desc: 'Tìm cặp 2 khối phẳng liền nhau ở cả tầng trên và dưới rồi hoán vị nhanh.', previewPuzzle: 'mirror2', is2x2: true }
  ];

  // Build unified catalog
  function buildCatalog() {
    const list = [];

    for (const a of LBL_3X3) {
      list.push(Object.assign({ puzzle: '3x3', set: 'lbl', previewPuzzle: '3x3' }, a));
    }
    for (const a of OLL_2LOOK) {
      list.push(Object.assign({ puzzle: '3x3', set: 'oll2', svgType: 'oll', previewPuzzle: '3x3' }, a));
    }
    for (const a of PLL_2LOOK) {
      list.push(Object.assign({ puzzle: '3x3', set: 'pll2', svgType: 'pll', previewPuzzle: '3x3' }, a));
    }
    for (const a of OLL_57) {
      list.push(Object.assign({ puzzle: '3x3', set: 'oll57', svgType: 'oll', previewPuzzle: '3x3' }, a));
    }
    for (const a of PLL_21) {
      list.push(Object.assign({ puzzle: '3x3', set: 'pll21', svgType: 'pll', previewPuzzle: '3x3' }, a));
    }
    for (const a of F2L_41) {
      list.push(Object.assign({ puzzle: '3x3', set: 'f2l41', svgType: 'f2l', previewPuzzle: '3x3' }, a));
    }

    for (const a of ORTEGA_OLL) {
      list.push(Object.assign({ puzzle: '2x2', set: 'ortega-oll', svgType: 'oll2', previewPuzzle: '2x2' }, a));
    }
    for (const a of ORTEGA_PBL) {
      list.push(Object.assign({ puzzle: '2x2', set: 'ortega-pbl', svgType: 'pbl2', previewPuzzle: '2x2' }, a));
    }
    for (const a of CLL_2X2) {
      list.push(Object.assign({ puzzle: '2x2', set: 'cll', svgType: 'pll2', previewPuzzle: '2x2' }, a));
    }

    for (const a of ALGS_4X4) {
      list.push(Object.assign({ puzzle: '4x4', svgType: '4x4', previewPuzzle: '4x4' }, a));
    }
    for (const a of ALGS_PYRA) {
      list.push(Object.assign({ puzzle: 'pyraminx', svgType: 'pyra', previewPuzzle: 'pyraminx' }, a));
    }
    for (const a of ALGS_SKEWB) {
      list.push(Object.assign({ puzzle: 'skewb', svgType: 'skewb', previewPuzzle: 'skewb' }, a));
    }
    for (const a of ALGS_MIRROR) {
      list.push(Object.assign({ puzzle: 'mirror', svgType: 'mirror' }, a));
    }

    return list;
  }

  const CATALOG = buildCatalog();

  /*************************************************************************
   * 4. MANDATORY STARTUP SELF-VALIDATION
   *************************************************************************/
  function validateCatalog() {
    let failures = 0;
    for (const item of CATALOG) {
      if (item.puzzle === '3x3' && (item.set === 'oll57' || item.set === 'oll2')) {
        const start = stateFromInverse(3, item.seq);
        const startF2L = isF2LIntact3x3(start);
        const end = start.clone().applySeq(item.seq);
        const endU = end.faces.U.every(c => c === end.faces.U[4]);
        const endF2L = isF2LIntact3x3(end);
        if (!startF2L || !endU || !endF2L) {
          failures++;
          console.warn('[RubikAlgs] OLL validation failed:', item.id, item.name, item.seq, { startF2L, endU, endF2L });
        }
      } else if (item.puzzle === '3x3' && (item.set === 'pll21' || item.set === 'pll2')) {
        const start = stateFromInverse(3, item.seq);
        const startU = start.faces.U.every(c => c === start.faces.U[4]);
        const startF2L = isF2LIntact3x3(start);
        const end = start.clone().applySeq(item.seq);
        const endAuf = isSolvedWithAUF(end);
        if (!startU || !startF2L || endAuf === -1) {
          failures++;
          console.warn('[RubikAlgs] PLL validation failed:', item.id, item.name, item.seq, { startU, startF2L, endAuf });
        }
      } else if (item.puzzle === '3x3' && item.set === 'f2l41') {
        const start = stateFromInverse(3, item.seq);
        const end = start.clone().applySeq(item.seq);
        const endAuf = isSolvedWithAUF(end);
        if (endAuf === -1) {
          failures++;
          console.warn('[RubikAlgs] F2L validation failed:', item.id, item.name, item.seq);
        }
      } else if (item.puzzle === '2x2' && (item.set === 'ortega-oll' || item.set === 'cll')) {
        const start = stateFromInverse(2, item.seq);
        const startD = start.faces.D.every(c => c === start.faces.D[0]);
        const startDL = item.set !== 'cll' || ['F', 'R', 'B', 'L'].every(s => start.faces[s][2] === start.faces[s][3]);
        const end = start.clone().applySeq(item.seq);
        const endU = end.faces.U.every(c => c === end.faces.U[0]);
        const endD = end.faces.D.every(c => c === end.faces.D[0]);
        if (!startD || !startDL || !endU || !endD) {
          failures++;
          console.warn('[RubikAlgs] 2x2 validation failed:', item.id, item.name, item.seq);
        }
      }
    }
    return failures;
  }

  const validationFailures = validateCatalog();

  /*************************************************************************
   * 5. SVG CACHE & RENDER DISPATCH
   *************************************************************************/
  const svgCache = new Map();
  function getSvgForItem(item) {
    if (svgCache.has(item.id)) return svgCache.get(item.id);
    let svg = '';
    switch (item.svgType) {
      case 'oll': svg = renderOllSvg(item.seq, 3); break;
      case 'pll': svg = renderPllSvg(item.seq, 3); break;
      case 'f2l': svg = renderF2LSvg(item.seq); break;
      case 'oll2': svg = renderOllSvg(item.seq, 2); break;
      case 'pll2': svg = renderPllSvg(item.seq, 2); break;
      case 'pbl2': svg = renderPbl2x2Svg(item.svgKind || 'adj-adj'); break;
      case '4x4': svg = render4x4Svg(item.svgKind || 'oll-parity'); break;
      case 'pyra': svg = renderPyraSvg(item.svgKind || 'cycle'); break;
      case 'skewb': svg = renderSkewbSvg(item.svgKind || 'sledge'); break;
      case 'mirror': svg = renderMirrorSvg(!!item.is2x2); break;
      default: svg = renderGeneric3x3Svg(item.seq); break;
    }
    svgCache.set(item.id, svg);
    return svg;
  }

  /*************************************************************************
   * 6. LEARNED STATE PERSISTENCE
   *************************************************************************/
  function loadLearned() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveLearned(map) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  /*************************************************************************
   * 7. UI CONTROLLER (#view-algs)
   *************************************************************************/
  const state = {
    puzzle: '3x3',
    set: 'all',
    group: 'all',
    status: 'all', // 'all' | 'learning' | 'learned'
    search: '',
    learned: loadLearned()
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSetLabel(puzzle, setId) {
    const list = SETS_BY_PUZZLE[puzzle] || [];
    const found = list.find(s => s.id === setId);
    return found ? found.name : setId;
  }

  function getFilteredItems() {
    const q = state.search.trim().toLowerCase();
    return CATALOG.filter(item => {
      if (item.puzzle !== state.puzzle) return false;
      if (state.set !== 'all' && item.set !== state.set) return false;
      if (state.group !== 'all' && item.group !== state.group) return false;
      const isLearned = !!state.learned[item.id];
      if (state.status === 'learned' && !isLearned) return false;
      if (state.status === 'learning' && isLearned) return false;
      if (q) {
        const hay = `${item.name} ${item.group} ${item.seq} ${item.desc} ${item.set}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function copyToClipboard(text, btn) {
    const done = () => {
      const orig = btn.textContent;
      btn.textContent = '✓ Đã chép';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('copied');
      }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, cb) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    cb();
  }

  function renderView() {
    const mount = document.getElementById('view-algs');
    if (!mount) return;

    const totalAll = CATALOG.length;
    const learnedAll = CATALOG.reduce((acc, it) => acc + (state.learned[it.id] ? 1 : 0), 0);
    const puzzleItems = CATALOG.filter(it => it.puzzle === state.puzzle);
    const puzzleLearned = puzzleItems.reduce((acc, it) => acc + (state.learned[it.id] ? 1 : 0), 0);
    const pct = totalAll > 0 ? Math.round((learnedAll / totalAll) * 100) : 0;

    const sets = SETS_BY_PUZZLE[state.puzzle] || [];
    if (!sets.some(s => s.id === state.set)) state.set = 'all';

    // Groups available in current puzzle + set
    const scopeItems = puzzleItems.filter(it => state.set === 'all' || it.set === state.set);
    const groups = [];
    const seenG = new Set();
    for (const it of scopeItems) {
      if (!seenG.has(it.group)) {
        seenG.add(it.group);
        groups.push(it.group);
      }
    }
    if (state.group !== 'all' && !seenG.has(state.group)) state.group = 'all';

    const filtered = getFilteredItems();
    const hasPreviewApi = !!(window.RubikLabAPI && typeof window.RubikLabAPI.previewAlg === 'function');

    const puzzleTabsHtml = PUZZLES.map(p => {
      const cnt = CATALOG.filter(it => it.puzzle === p.id).length;
      const active = p.id === state.puzzle ? ' active' : '';
      return `<button type="button" class="algs-puzzle-tab${active}" data-puzzle="${p.id}">
        <span>${escapeHtml(p.name)}</span>
        <span class="algs-tab-count">${cnt}</span>
      </button>`;
    }).join('');

    const setChipsHtml = sets.map(s => {
      const cnt = s.id === 'all'
        ? puzzleItems.length
        : puzzleItems.filter(it => it.set === s.id).length;
      const active = s.id === state.set ? ' active' : '';
      const label = s.id === 'all' ? `${s.name} (${cnt})` : s.name;
      return `<button type="button" class="algs-set-chip${active}" data-set="${s.id}">${escapeHtml(label)}</button>`;
    }).join('');

    const groupOptsHtml = `<option value="all">Tất cả nhóm (${groups.length})</option>` +
      groups.map(g => `<option value="${escapeHtml(g)}"${state.group === g ? ' selected' : ''}>${escapeHtml(g)}</option>`).join('');

    const cardsHtml = filtered.length === 0
      ? `<div class="algs-empty">Không tìm thấy công thức phù hợp với bộ lọc hiện tại.</div>`
      : `<div class="algs-grid">${filtered.map(item => {
          const isLearned = !!state.learned[item.id];
          const svg = getSvgForItem(item);
          const previewBtn = hasPreviewApi
            ? `<button type="button" class="alg-btn alg-btn-3d" data-preview="${escapeHtml(item.id)}">▶ Xem 3D</button>`
            : '';
          return `<article class="alg-card${isLearned ? ' is-learned' : ''}" data-id="${escapeHtml(item.id)}">
            <div class="alg-card-head">
              <div class="alg-card-title-group">
                <div class="alg-card-name">${escapeHtml(item.name)}</div>
                <div class="alg-card-badges">
                  <span class="alg-badge set">${escapeHtml(getSetLabel(item.puzzle, item.set))}</span>
                  <span class="alg-badge">${escapeHtml(item.group)}</span>
                </div>
              </div>
              <button type="button" class="alg-learn-toggle${isLearned ? ' learned' : ''}" data-toggle="${escapeHtml(item.id)}">
                ${isLearned ? '✓ Đã thuộc' : '○ Đang học'}
              </button>
            </div>
            <div class="alg-card-body">
              <div class="alg-svg-box">${svg}</div>
              <div class="alg-info-col">
                <div class="alg-seq-box">${escapeHtml(item.seq)}</div>
                <div class="alg-card-desc">${escapeHtml(item.desc)}</div>
              </div>
            </div>
            <div class="alg-card-actions">
              <button type="button" class="alg-btn" data-copy="${escapeHtml(item.id)}">📋 Sao chép</button>
              ${previewBtn}
            </div>
          </article>`;
        }).join('')}</div>`;

    mount.innerHTML = `
      <div class="algs-shell">
        <section class="algs-panel">
          <div class="algs-top-bar">
            <div class="algs-title-wrap">
              <h2>📚 Thư viện Công thức Rubik</h2>
              <p>Đầy đủ F2L (41), OLL (57), PLL (21), 2-Look, Ortega, CLL, 4x4 Parity, Pyraminx, Skewb & Mirror — kèm sơ đồ SVG tự động.</p>
            </div>
            <div class="algs-progress-box">
              <div class="algs-progress-head">
                <span>Tiến độ chung: <strong>${learnedAll} / ${totalAll}</strong> công thức đã thuộc</span>
                <span>${pct}%</span>
              </div>
              <div class="algs-progress-track">
                <div class="algs-progress-fill" style="width:${pct}%"></div>
              </div>
              <div style="font-size:0.74rem;color:var(--muted);margin-top:4px;">
                ${escapeHtml(PUZZLES.find(p => p.id === state.puzzle)?.name || state.puzzle)}: ${puzzleLearned} / ${puzzleItems.length} đã thuộc
              </div>
            </div>
          </div>

          <div class="algs-puzzle-tabs" role="tablist">${puzzleTabsHtml}</div>
          <div class="algs-set-chips">${setChipsHtml}</div>

          <div class="algs-filters">
            <div class="algs-search-wrap">
              <span class="algs-search-icon">🔍</span>
              <input type="search" id="algsSearchInput" class="algs-search-input" placeholder="Tìm tên trường hợp, ký hiệu (vd: Sune, R U R', T-Perm...)" value="${escapeHtml(state.search)}" />
            </div>
            <select id="algsGroupSelect" class="algs-select" aria-label="Lọc theo nhóm">${groupOptsHtml}</select>
            <div class="algs-status-pills" role="group" aria-label="Lọc trạng thái học">
              <button type="button" class="algs-status-btn${state.status === 'all' ? ' active' : ''}" data-status="all">Tất cả</button>
              <button type="button" class="algs-status-btn${state.status === 'learning' ? ' active' : ''}" data-status="learning">Đang học</button>
              <button type="button" class="algs-status-btn${state.status === 'learned' ? ' active' : ''}" data-status="learned">Đã thuộc</button>
            </div>
          </div>
        </section>

        <div class="algs-results-meta">
          <span>Hiển thị <strong>${filtered.length}</strong> / ${puzzleItems.length} công thức</span>
        </div>

        ${cardsHtml}
      </div>
    `;

    bindEvents(mount);
  }

  function bindEvents(mount) {
    mount.querySelectorAll('.algs-puzzle-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        state.puzzle = btn.dataset.puzzle;
        state.set = 'all';
        state.group = 'all';
        renderView();
      });
    });

    mount.querySelectorAll('.algs-set-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        state.set = btn.dataset.set;
        state.group = 'all';
        renderView();
      });
    });

    const searchInput = mount.querySelector('#algsSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        state.search = e.target.value;
        renderView();
        const nextInput = document.getElementById('algsSearchInput');
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch (err) {}
        }
      });
    }

    const groupSelect = mount.querySelector('#algsGroupSelect');
    if (groupSelect) {
      groupSelect.addEventListener('change', (e) => {
        state.group = e.target.value;
        renderView();
      });
    }

    mount.querySelectorAll('.algs-status-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.status = btn.dataset.status;
        renderView();
      });
    });

    mount.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggle;
        if (state.learned[id]) delete state.learned[id];
        else state.learned[id] = true;
        saveLearned(state.learned);
        renderView();
      });
    });

    mount.querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = CATALOG.find(it => it.id === btn.dataset.copy);
        if (item) copyToClipboard(item.seq, btn);
      });
    });

    mount.querySelectorAll('[data-preview]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = CATALOG.find(it => it.id === btn.dataset.preview);
        if (!item) return;
        if (window.RubikLabAPI && typeof window.RubikLabAPI.previewAlg === 'function') {
          window.RubikLabAPI.previewAlg(item.seq, item.previewPuzzle || '3x3');
        }
      });
    });
  }

  // Re-render when switching to algs view (so RubikLabAPI.previewAlg availability is always fresh)
  window.addEventListener('rubiklab:viewchange', (e) => {
    if (e.detail && e.detail.view === 'algs') {
      renderView();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderView);
  } else {
    renderView();
  }

  window.RubikAlgs = {
    catalog: CATALOG,
    puzzles: PUZZLES,
    validate: validateCatalog,
    validationFailures,
    render: renderView,
    invertAlg
  };
})();
