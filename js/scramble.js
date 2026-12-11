/* RubikLab Scramble Generator & Net Renderer */
(function () {
  'use strict';

  const STD_COLORS = {
    U: '#f8fafc',
    D: '#facc15',
    F: '#22c55e',
    B: '#2563eb',
    R: '#ef4444',
    L: '#f97316'
  };

  const STD_PYRA_COLORS = {
    F: '#22c55e',
    R: '#ef4444',
    L: '#2563eb',
    D: '#facc15'
  };

  function getCubeHex(code) {
    if (typeof COLORS !== 'undefined' && COLORS[code] && COLORS[code].hex) {
      return COLORS[code].hex;
    }
    return STD_COLORS[code] || '#888888';
  }

  function getPyraHex(code) {
    if (typeof PYRA_COLORS !== 'undefined' && PYRA_COLORS[code] && PYRA_COLORS[code].hex) {
      return PYRA_COLORS[code].hex;
    }
    return STD_PYRA_COLORS[code] || '#888888';
  }

  function randInt(max) {
    return Math.floor(Math.random() * max);
  }

  function pick(arr) {
    return arr[randInt(arr.length)];
  }

  function tokenizeMoves(str) {
    if (!str || typeof str !== 'string') return [];
    return str.replace(/[()[\]]/g, ' ').trim().split(/\s+/).filter(Boolean);
  }

  function invertMove(m) {
    if (!m) return m;
    if (m.endsWith('2')) return m;
    if (m.endsWith("'")) return m.slice(0, -1);
    return m + "'";
  }

  function invertSequence(seq) {
    const tokens = Array.isArray(seq) ? seq : tokenizeMoves(seq);
    const out = [];
    for (let i = tokens.length - 1; i >= 0; i--) {
      out.push(invertMove(tokens[i]));
    }
    return out;
  }

  function simplifyMoves(moves, mod = 4) {
    const out = [];
    for (const m of moves) {
      if (!m) continue;
      const base = m.replace(/['2]/g, '');
      const pow = m.endsWith('2') ? 2 : (m.endsWith("'") ? mod - 1 : 1);
      if (out.length > 0 && out[out.length - 1].base === base) {
        out[out.length - 1].pow = (out[out.length - 1].pow + pow) % mod;
        if (out[out.length - 1].pow === 0) out.pop();
      } else {
        out.push({ base, pow: pow % mod });
      }
    }
    return out
      .filter(item => item.pow !== 0)
      .map(item => {
        if (item.pow === 2 && mod === 4) return item.base + '2';
        if (item.pow === mod - 1) return item.base + "'";
        return item.base;
      });
  }

  /*************************************************************************
   * 1. SELF-CONTAINED NxN FACELET SIMULATOR (matches NxNCube in index.html)
   *************************************************************************/
  const OPPOSITE_FACE = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };

  class SimCube {
    constructor(n) {
      this.n = n;
      this.reset();
    }

    reset() {
      const n = this.n;
      this.faces = {
        U: Array(n * n).fill('U'),
        D: Array(n * n).fill('D'),
        F: Array(n * n).fill('F'),
        B: Array(n * n).fill('B'),
        R: Array(n * n).fill('R'),
        L: Array(n * n).fill('L')
      };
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

    applyLayerCW(face, depth = 0) {
      const n = this.n;
      if (depth < 0 || depth >= n) return;
      const f = this.faces;
      const get = (fn, r, c) => f[fn][r * n + c];
      const set = (fn, r, c, v) => { f[fn][r * n + c] = v; };

      if (depth === 0) f[face] = this.rotFaceCW(f[face]);
      if (depth === n - 1) f[OPPOSITE_FACE[face]] = this.rotFaceCCW(f[OPPOSITE_FACE[face]]);

      const tmp = Array(n);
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

    parseMove(token) {
      const m = /^(\d+)?([RUFLDBMESxyz]|[rufldb])(w)?(['2])?$/.exec(token);
      if (!m) return null;
      const prefixNum = m[1] ? parseInt(m[1], 10) : null;
      const ch = m[2];
      const hasW = Boolean(m[3]);
      const mod = m[4] || '';
      const times = mod === '2' ? 2 : (mod === "'" ? 3 : 1);
      const n = this.n;

      if (ch === 'x' || ch === 'y' || ch === 'z') {
        const face = ch === 'x' ? 'R' : (ch === 'y' ? 'U' : 'F');
        const depths = [];
        for (let d = 0; d < n; d++) depths.push(d);
        return { face, depths, times };
      }

      if (ch === 'M' || ch === 'E' || ch === 'S') {
        const face = ch === 'M' ? 'L' : (ch === 'E' ? 'D' : 'F');
        const depths = [];
        if (n >= 3) {
          if (n % 2 === 1) {
            depths.push(Math.floor(n / 2));
          } else {
            depths.push(n / 2 - 1, n / 2);
          }
        }
        return { face, depths, times };
      }

      const isLower = ch >= 'a' && ch <= 'z';
      const face = ch.toUpperCase();
      const depths = [];

      if (prefixNum !== null && !hasW && !isLower) {
        // Inner slice notation e.g. 2R
        const d = prefixNum - 1;
        if (d >= 0 && d < n) depths.push(d);
      } else {
        const count = (hasW || isLower) ? (prefixNum || 2) : 1;
        const limit = Math.min(count, n);
        for (let d = 0; d < limit; d++) depths.push(d);
      }
      return { face, depths, times };
    }

    applyMove(token) {
      const parsed = this.parseMove(token);
      if (!parsed) return false;
      for (let t = 0; t < parsed.times; t++) {
        for (let i = 0; i < parsed.depths.length; i++) {
          this.applyLayerCW(parsed.face, parsed.depths[i]);
        }
      }
      return true;
    }

    applySequence(seq) {
      const tokens = Array.isArray(seq) ? seq : tokenizeMoves(seq);
      for (let i = 0; i < tokens.length; i++) {
        this.applyMove(tokens[i]);
      }
    }
  }

  /*************************************************************************
   * 2. PUZZLE DEFINITIONS & SCRAMBLE TYPES
   *************************************************************************/
  const PUZZLES = [
    { id: '2x2', name: '2x2x2' },
    { id: '3x3', name: '3x3x3' },
    { id: '4x4', name: '4x4x4' },
    { id: '5x5', name: '5x5x5' },
    { id: '6x6', name: '6x6x6' },
    { id: '7x7', name: '7x7x7' },
    { id: 'mirror2', name: 'Mirror 2x2' },
    { id: 'mirror', name: 'Mirror 3x3' },
    { id: 'pyraminx', name: 'Pyraminx' },
    { id: 'skewb', name: 'Skewb' },
    { id: 'megaminx', name: 'Megaminx' },
    { id: 'sq1', name: 'Square-1' },
    { id: 'clock', name: 'Clock' }
  ];

  const SCRAMBLE_TYPES = {
    '3x3': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (25 bước)' },
      { id: 'ru', name: '2-gen (R, U)' },
      { id: 'ruf', name: '3-gen (R, U, F)' },
      { id: 'mu', name: '2-gen (M, U)' },
      { id: 'll', name: 'Last Layer (Tầng cuối)' },
      { id: 'pll', name: 'PLL luyện tập' },
      { id: 'oll', name: 'OLL luyện tập' },
      { id: 'f2l', name: 'F2L luyện tập' },
      { id: 'cross', name: 'Cross dễ (4–6 bước)' },
      { id: 'edges', name: 'Chỉ cạnh (Edges)' },
      { id: 'corners', name: 'Chỉ góc (Corners)' }
    ],
    '2x2': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (11 bước)' },
      { id: 'ru', name: '2-gen (R, U)' }
    ],
    '4x4': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (40 bước)' },
      { id: 'ru-wide', name: '2-gen rộng (R, Rw, U, Uw)' }
    ],
    '5x5': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (60 bước)' }
    ],
    '6x6': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (80 bước)' }
    ],
    '7x7': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (100 bước)' }
    ],
    'mirror2': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (11 bước)' }
    ],
    'mirror': [
      { id: 'wca', name: 'WCA Ngẫu nhiên (25 bước)' }
    ],
    'pyraminx': [
      { id: 'wca', name: 'WCA Ngẫu nhiên' }
    ],
    'skewb': [
      { id: 'wca', name: 'WCA Ngẫu nhiên' }
    ],
    'megaminx': [
      { id: 'wca', name: 'WCA Pochmann' }
    ],
    'sq1': [
      { id: 'wca', name: 'WCA Ngẫu nhiên' }
    ],
    'clock': [
      { id: 'wca', name: 'WCA Ngẫu nhiên' }
    ]
  };

  /*************************************************************************
   * 3. 3x3 SUBSET ALGORITHM TABLES (OLL, PLL, F2L, EDGES, CORNERS)
   *************************************************************************/
  const OLL_ALGS = [
    // OCLL (all edges oriented)
    "R U R' U R U2 R'",                                 // Sune
    "R U2 R' U' R U' R'",                               // Antisune
    "R U2 R' U' R U R' U' R U' R'",                     // H
    "R U2 R2 U' R2 U' R2 U2 R",                         // Pi
    "R2 D R' U2 R D' R' U2 R'",                         // U
    "r U R' U' r' F R F'",                              // T
    "F' r U R' U' r' F R",                              // L (bowtie)
    // T-shapes / P-shapes / C-shapes
    "R U R' U' R' F R F'",                              // T-shape 45
    "F R U R' U' F'",                                   // T-shape 44
    "R' U' F U R U' R' F' R",                           // P-shape 32
    "R U B' U' R' U R B R'",                            // P-shape 31
    "R' U' F' U F R",                                  // P-shape 43
    "R U R2 U' R' F R U R U' F'",                       // C-shape 34
    "R' U' R' F R F' U R",                              // C-shape 46
    // Line / L / Square / Fish / Knight / Dot / W / Awkward
    "f R U R' U' f'",                                   // L-shape (small f)
    "F U R U' R' F'",                                   // L-shape
    "r U2 R' U' R U' r'",                               // Fat Antisune
    "r' U2 R U R' U r",                                 // Fat Sune
    "R U R' U R' F R F' U2 R' F R F'",                  // Dot 1
    "F R U R' U' F' f R U R' U' f'",                    // Dot 2
    "R U2 R2 F R F' U2 R' F R F'",                      // Dot 17
    "r U R' U R U2 r'",                                 // Square 5
    "r' U' R U' R' U2 r",                               // Square 6
    "R U R' U' R' F R2 U R' U' F'",                     // Fish 9
    "R U R' U R' F R F' R U2 R'",                       // Fish 10
    "R U R' U R U' R' U' R' F R F'",                    // W 36
    "F R' F' R U R U' R'",                              // W 37
    "R' F R U R' U' F' U R",                            // Z / Lightning 40
    "R U R' U R U2 R' F R U R' U' F'",                  // Lightning 39
    "r U' r' U' r U r' F' U F"                          // Knight 13
  ];

  const PLL_ALGS = [
    "R' F R' B2 R F' R' B2 R2",                         // Aa
    "R2 B2 R F R' B2 R F' R",                           // Ab
    "R B' R' F R B R' F' R B R' F R B' R' F'",         // E
    "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",    // F
    "R2 U R' U R' U' R U' R2 D U' R' U R D'",           // Ga
    "R' U' R U D' R2 U R' U R U' R U' R2 D",            // Gb
    "R2 U' R U' R U R' U R2 D' U R U' R' D",            // Gc
    "R U R' U' D R2 U' R U' R' U R' U R2 D'",           // Gd
    "M2 U M2 U2 M2 U M2",                               // H
    "R' U L' U2 R U' R' U2 R L",                        // Ja
    "R U R' F' R U R' U' R' F R2 U' R'",                // Jb
    "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", // Na
    "R' U R U' R' F' U' F R U R' F R' F' R U' R",       // Nb
    "R U' R' U' R U R D R' U' R D' R' U2 R'",           // Ra
    "R' U2 R U2 R' F R U R' U' R' F' R2",               // Rb
    "R U R' U' R' F R2 U' R' U' R U R' F'",             // T
    "R U' R U R U R U' R' U' R2",                       // Ua
    "R2 U R U R' U' R' U' R' U R'",                     // Ub
    "R' U R' U' R D' R' D R' U D' R2 U' R2 D R2",       // V
    "F R U' R' U' R U R' F' R U R' U' R' F R F'",       // Y
    "M2 U M2 U M' U2 M2 U2 M'"                          // Z
  ];

  const F2L_ALGS = [
    "R U R'",
    "R U' R'",
    "F' U' F",
    "F' U F",
    "R U2 R' U' R U R'",
    "U R U' R'",
    "U' F' U F",
    "U' R U R' U2 R U' R'",
    "U F' U' F U2 F' U F",
    "U' R U' R' U R U R'",
    "U F' U F U' F' U' F",
    "R U2 R' U2 R U' R'",
    "F' U2 F U2 F' U F",
    "R U' R' U R U' R' U2 R U' R'",
    "R U R' U' R U R' U' R U R'",
    "R U' R' U' R U R' U' R U2 R'",
    "U R U2 R' U R U' R'",
    "U' F' U2 F U' F' U F",
    "R U R' U' R U R'",
    "F' U' F U F' U' F",
    "R U' R' U2 F' U' F",
    "F' U F U2 R U R'",
    "L' U' L",
    "L' U L U' L' U' L",
    "B U B' U' B U B'"
  ];

  // Pure edge cycles / flips (preserve all 8 corners and 6 centers)
  const EDGE_GENERATORS = [
    "M2 U M2 U2 M2 U M2",
    "M2 U M U2 M' U M2",
    "M2 U' M U2 M' U' M2",
    "M' U2 M U2",
    "M U2 M' U2",
    "M2 U M2 U M' U2 M2 U2 M' U2",
    "M' U M' U M' U2 M U M U M U2"
  ];

  // Pure corner 3-cycles (preserve all 12 edges and 6 centers)
  const CORNER_GENERATORS = [
    "R' D' R U R' D R U'",
    "R' D' R U2 R' D R U2",
    "R' D2 R U R' D2 R U'",
    "U R' D' R U' R' D R",
    "L D L' U' L D' L' U",
    "R' F R' B2 R F' R' B2 R2",
    "R2 B2 R F R' B2 R F' R"
  ];

  const AUF_OPTIONS = ['', 'U', "U'", 'U2'];

  /*************************************************************************
   * 4. NxN SCRAMBLE GENERATORS
   *************************************************************************/
  const FACE_AXIS = {
    R: 0, L: 0, M: 0,
    U: 1, D: 1, E: 1,
    F: 2, B: 2, S: 2
  };

  function getAxisOfMoveToken(base) {
    const clean = base.replace(/^\d+/, '').replace(/w$/i, '').toUpperCase();
    return FACE_AXIS[clean] !== undefined ? FACE_AXIS[clean] : -1;
  }

  function generateRandomMoves(bases, length, modifiers) {
    const mods = modifiers || ['', "'", '2'];
    const out = [];
    let currentAxis = -1;
    let usedOnAxis = new Set();

    for (let i = 0; i < length; i++) {
      let candidates = bases.filter(b => {
        const ax = getAxisOfMoveToken(b);
        if (ax === currentAxis && usedOnAxis.has(b)) return false;
        return true;
      });
      if (candidates.length === 0) candidates = bases;
      const base = pick(candidates);
      const ax = getAxisOfMoveToken(base);
      if (ax !== currentAxis) {
        currentAxis = ax;
        usedOnAxis = new Set([base]);
      } else {
        usedOnAxis.add(base);
      }
      out.push(base + pick(mods));
    }
    return out.join(' ');
  }

  function generateConjugatedSubset(generators, count, setupPool) {
    const seq = [];
    for (let i = 0; i < count; i++) {
      const gen = tokenizeMoves(pick(generators));
      const setupLen = 1 + randInt(2);
      const setup = [];
      let lastAxis = -1;
      for (let s = 0; s < setupLen; s++) {
        const choices = setupPool.filter(m => getAxisOfMoveToken(m) !== lastAxis);
        const f = pick(choices);
        lastAxis = getAxisOfMoveToken(f);
        setup.push(f + pick(['', "'", '2']));
      }
      const invSetup = invertSequence(setup);
      seq.push(...setup, ...gen, ...invSetup);
    }
    return simplifyMoves(seq, 4).join(' ');
  }

  function generateNxN(puzzleId, typeId) {
    const t = typeId || 'wca';
    if (puzzleId === '2x2' || puzzleId === 'mirror2') {
      if (t === 'ru') return generateRandomMoves(['R', 'U'], 11);
      return generateRandomMoves(['R', 'U', 'F'], 11);
    }

    if (puzzleId === '3x3' || puzzleId === 'mirror') {
      if (t === 'ru') return generateRandomMoves(['R', 'U'], 25);
      if (t === 'ruf') return generateRandomMoves(['R', 'U', 'F'], 25);
      if (t === 'mu') return generateRandomMoves(['M', 'U'], 25);
      if (t === 'cross') return generateRandomMoves(['U', 'D', 'L', 'R', 'F', 'B'], 4 + randInt(3));

      if (t === 'oll') {
        const alg = tokenizeMoves(pick(OLL_ALGS));
        const pre = pick(AUF_OPTIONS);
        const post = pick(AUF_OPTIONS);
        const sol = [...(pre ? [pre] : []), ...alg, ...(post ? [post] : [])];
        return simplifyMoves(invertSequence(sol), 4).join(' ');
      }
      if (t === 'pll') {
        const alg = tokenizeMoves(pick(PLL_ALGS));
        const pre = pick(AUF_OPTIONS);
        const post = pick(AUF_OPTIONS);
        const sol = [...(pre ? [pre] : []), ...alg, ...(post ? [post] : [])];
        return simplifyMoves(invertSequence(sol), 4).join(' ');
      }
      if (t === 'll') {
        const oll = tokenizeMoves(pick(OLL_ALGS));
        const pll = tokenizeMoves(pick(PLL_ALGS));
        const a1 = pick(AUF_OPTIONS);
        const a2 = pick(AUF_OPTIONS);
        const a3 = pick(AUF_OPTIONS);
        const sol = [
          ...(a1 ? [a1] : []),
          ...oll,
          ...(a2 ? [a2] : []),
          ...pll,
          ...(a3 ? [a3] : [])
        ];
        return simplifyMoves(invertSequence(sol), 4).join(' ');
      }
      if (t === 'f2l') {
        const alg = tokenizeMoves(pick(F2L_ALGS));
        const pre = pick(AUF_OPTIONS);
        const sol = [...(pre ? [pre] : []), ...alg];
        return simplifyMoves(invertSequence(sol), 4).join(' ');
      }
      if (t === 'edges') {
        return generateConjugatedSubset(EDGE_GENERATORS, 3, ['U', 'D', 'R', 'L', 'F', 'B']);
      }
      if (t === 'corners') {
        return generateConjugatedSubset(CORNER_GENERATORS, 3, ['U', 'D', 'R', 'L', 'F', 'B']);
      }
      return generateRandomMoves(['U', 'D', 'L', 'R', 'F', 'B'], 25);
    }

    if (puzzleId === '4x4') {
      if (t === 'ru-wide') return generateRandomMoves(['R', 'Rw', 'U', 'Uw'], 40);
      return generateRandomMoves(['U', 'D', 'L', 'R', 'F', 'B', 'Uw', 'Rw', 'Fw'], 40);
    }
    if (puzzleId === '5x5') {
      return generateRandomMoves(['U', 'D', 'L', 'R', 'F', 'B', 'Uw', 'Dw', 'Lw', 'Rw', 'Fw', 'Bw'], 60);
    }
    if (puzzleId === '6x6') {
      return generateRandomMoves([
        'U', 'D', 'L', 'R', 'F', 'B',
        '2Uw', '2Dw', '2Lw', '2Rw', '2Fw', '2Bw',
        '3Uw', '3Rw', '3Fw'
      ], 80);
    }
    if (puzzleId === '7x7') {
      return generateRandomMoves([
        'U', 'D', 'L', 'R', 'F', 'B',
        '2Uw', '2Dw', '2Lw', '2Rw', '2Fw', '2Bw',
        '3Uw', '3Dw', '3Lw', '3Rw', '3Fw', '3Bw'
      ], 100);
    }
    return '';
  }

  /*************************************************************************
   * 5. OTHER PUZZLE SCRAMBLE GENERATORS
   *************************************************************************/
  function generatePyraminx() {
    const main = [];
    const faces = ['U', 'L', 'R', 'B'];
    let last = '';
    for (let i = 0; i < 11; i++) {
      const f = pick(faces.filter(x => x !== last));
      last = f;
      main.push(f + (Math.random() < 0.5 ? '' : "'"));
    }
    const tips = ['u', 'l', 'r', 'b'];
    for (const tip of tips) {
      const r = randInt(3);
      if (r === 1) main.push(tip);
      else if (r === 2) main.push(tip + "'");
    }
    return main.join(' ');
  }

  function generateSkewb() {
    const faces = ['R', 'U', 'L', 'B'];
    const out = [];
    let last = '';
    for (let i = 0; i < 9; i++) {
      const f = pick(faces.filter(x => x !== last));
      last = f;
      out.push(f + (Math.random() < 0.5 ? '' : "'"));
    }
    return out.join(' ');
  }

  function generateMegaminx() {
    const lines = [];
    for (let line = 0; line < 7; line++) {
      const tokens = [];
      for (let i = 0; i < 5; i++) {
        tokens.push(Math.random() < 0.5 ? 'R++' : 'R--');
        tokens.push(Math.random() < 0.5 ? 'D++' : 'D--');
      }
      tokens.push(Math.random() < 0.5 ? 'U' : "U'");
      lines.push(tokens.join(' '));
    }
    return lines.join('\n');
  }

  // Square-1 real shape & piece simulator
  function createSolvedSq1() {
    // 12 units per layer. Corners occupy 2 consecutive slots (same id), edges 1 slot.
    // Piece metadata gives colors so we can also render top/bottom SVG.
    const U = [
      'UC0', 'UC0', 'UE0',
      'UC1', 'UC1', 'UE1',
      'UC2', 'UC2', 'UE2',
      'UC3', 'UC3', 'UE3'
    ];
    const D = [
      'DE0', 'DC0', 'DC0',
      'DE1', 'DC1', 'DC1',
      'DE2', 'DC2', 'DC2',
      'DE3', 'DC3', 'DC3'
    ];
    return { U, D };
  }

  function rotSq1Layer(arr, amount) {
    // Positive x/y rotates layer CW; seam moves backwards by `amount`
    const k = ((-amount % 12) + 12) % 12;
    return arr.slice(k).concat(arr.slice(0, k));
  }

  function canSq1Slice(U, D) {
    return U[0] !== U[11] && U[5] !== U[6] && D[0] !== D[11] && D[5] !== D[6];
  }

  function applySq1Slice(state) {
    const topHalf = state.U.slice(0, 6).reverse();
    const botHalf = state.D.slice(0, 6).reverse();
    state.U = botHalf.concat(state.U.slice(6));
    state.D = topHalf.concat(state.D.slice(6));
  }

  function generateSq1() {
    const state = createSolvedSq1();
    const len = 12 + randInt(4); // 12 to 15 moves
    const moves = [];

    for (let i = 0; i < len; i++) {
      const validPairs = [];
      for (let x = -5; x <= 6; x++) {
        for (let y = -5; y <= 6; y++) {
          if (x === 0 && y === 0) continue;
          const uNext = rotSq1Layer(state.U, x);
          const dNext = rotSq1Layer(state.D, y);
          if (canSq1Slice(uNext, dNext)) {
            validPairs.push([x, y, uNext, dNext]);
          }
        }
      }
      const chosen = pick(validPairs);
      state.U = chosen[2];
      state.D = chosen[3];
      applySq1Slice(state);
      moves.push(`(${chosen[0]},${chosen[1]}) /`);
    }
    return moves.join(' ');
  }

  function generateClock() {
    const fmt = (n) => (n < 0 ? `${Math.abs(n)}-` : `${n}+`);
    const randTurn = () => randInt(12) - 5; // -5 .. +6
    const front = ['UR', 'DR', 'DL', 'UL', 'U', 'R', 'D', 'L', 'ALL'];
    const back = ['U', 'R', 'D', 'L', 'ALL'];
    const parts = [];
    for (const p of front) parts.push(p + fmt(randTurn()));
    parts.push('y2');
    for (const p of back) parts.push(p + fmt(randTurn()));
    return parts.join(' ');
  }

  /*************************************************************************
   * 6. SVG NET RENDERERS
   *************************************************************************/
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          el.setAttribute(k, String(attrs[k]));
        }
      }
    }
    return el;
  }

  function shrinkPoly(pts, factor) {
    const n = pts.length;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      cx += pts[i][0];
      cy += pts[i][1];
    }
    cx /= n;
    cy /= n;
    return pts.map(p => [cx + (p[0] - cx) * factor, cy + (p[1] - cy) * factor]);
  }

  function ptsAttr(pts) {
    return pts.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
  }

  function renderNxNNet(n, scramble, containerEl, isMirror) {
    const cube = new SimCube(n);
    cube.applySequence(scramble);

    const faceSize = n <= 3 ? 84 : (n <= 5 ? 96 : 108);
    const pad = Math.max(3, Math.round(faceSize * 0.06));
    const inner = faceSize - 2 * pad;
    const gap = Math.max(1.2, (inner / n) * 0.14);
    const cell = (inner - gap * (n - 1)) / n;
    const stickerRx = Math.max(1.2, cell * 0.22);
    const faceRx = Math.max(5, pad * 1.35);
    const faceGap = 6;
    const margin = 4;

    const width = margin * 2 + 4 * faceSize + 3 * faceGap;
    const height = margin * 2 + 3 * faceSize + 2 * faceGap;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      role: 'img',
      'aria-label': `Sơ đồ Rubik ${n}x${n}`,
      style: 'width:100%;max-width:340px;height:auto;display:block;margin:0 auto;'
    });

    const layout = [
      { f: 'U', col: 1, row: 0 },
      { f: 'L', col: 0, row: 1 },
      { f: 'F', col: 1, row: 1 },
      { f: 'R', col: 2, row: 1 },
      { f: 'B', col: 3, row: 1 },
      { f: 'D', col: 1, row: 2 }
    ];

    for (const item of layout) {
      const fx = margin + item.col * (faceSize + faceGap);
      const fy = margin + item.row * (faceSize + faceGap);

      svg.appendChild(svgEl('rect', {
        x: fx,
        y: fy,
        width: faceSize,
        height: faceSize,
        rx: faceRx,
        ry: faceRx,
        fill: '#090d16',
        stroke: '#1e293b',
        'stroke-width': 1
      }));

      const faceArr = cube.faces[item.f];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const sx = fx + pad + c * (cell + gap);
          const sy = fy + pad + r * (cell + gap);
          const code = faceArr[r * n + c];
          svg.appendChild(svgEl('rect', {
            x: sx.toFixed(2),
            y: sy.toFixed(2),
            width: cell.toFixed(2),
            height: cell.toFixed(2),
            rx: stickerRx.toFixed(2),
            ry: stickerRx.toFixed(2),
            fill: getCubeHex(code)
          }));
        }
      }
    }

    containerEl.appendChild(svg);

    if (isMirror) {
      const cap = document.createElement('div');
      cap.textContent = 'Mirror: màu thể hiện vị trí khối';
      cap.style.cssText = 'text-align:center;font-size:0.75rem;color:var(--muted,#94a3b8);margin-top:6px;';
      containerEl.appendChild(cap);
    }
  }

  function createFallbackPyraminx() {
    const faces = {
      F: Array(9).fill('F'),
      R: Array(9).fill('R'),
      L: Array(9).fill('L'),
      D: Array(9).fill('D')
    };
    const cycle3 = (a, b, c) => {
      const t = faces[a[0]][a[1]];
      faces[a[0]][a[1]] = faces[c[0]][c[1]];
      faces[c[0]][c[1]] = faces[b[0]][b[1]];
      faces[b[0]][b[1]] = t;
    };
    const turnCW = (base) => {
      const isTip = base === base.toLowerCase();
      const v = base.toUpperCase();
      if (v === 'U') {
        cycle3(['F',0], ['L',0], ['R',0]);
        if (!isTip) { cycle3(['F',1], ['L',1], ['R',1]); cycle3(['F',2], ['L',2], ['R',2]); cycle3(['F',3], ['L',3], ['R',3]); }
      } else if (v === 'L') {
        cycle3(['F',4], ['D',0], ['L',8]);
        if (!isTip) { cycle3(['F',1], ['D',3], ['L',6]); cycle3(['F',5], ['D',2], ['L',7]); cycle3(['F',6], ['D',1], ['L',3]); }
      } else if (v === 'R') {
        cycle3(['F',8], ['R',4], ['D',8]);
        if (!isTip) { cycle3(['F',3], ['R',6], ['D',7]); cycle3(['F',7], ['R',5], ['D',6]); cycle3(['F',6], ['R',1], ['D',3]); }
      } else if (v === 'B') {
        cycle3(['R',8], ['L',4], ['D',4]);
        if (!isTip) { cycle3(['R',3], ['L',6], ['D',5]); cycle3(['R',7], ['L',5], ['D',6]); cycle3(['R',6], ['L',1], ['D',1]); }
      }
    };
    return {
      faces,
      applyMove(move) {
        const prime = move.endsWith("'");
        const base = move.replace("'", '');
        const times = prime ? 2 : 1;
        for (let i = 0; i < times; i++) turnCW(base);
      }
    };
  }

  function renderPyraminxNet(scramble, containerEl) {
    const pyra = (typeof PyraminxPuzzle === 'function')
      ? new PyraminxPuzzle()
      : createFallbackPyraminx();

    const tokens = tokenizeMoves(scramble);
    for (const tok of tokens) {
      if (/^[ULRBulrb]'?$/.test(tok)) {
        pyra.applyMove(tok, false);
      }
    }

    const S = 110;
    const H = S * Math.sqrt(3) / 2;
    const M = 10;
    const width = M * 2 + 2 * S;
    const height = M * 2 + 2 * H;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${width.toFixed(1)} ${height.toFixed(1)}`,
      role: 'img',
      'aria-label': 'Sơ đồ Pyraminx',
      style: 'width:100%;max-width:260px;height:auto;display:block;margin:0 auto;'
    });

    // Unfolded net matching PyraminxPuzzle faceDefs:
    // F: A=U, B=L, C=R (pointing up in center)
    // L: A=U, B=B, C=L (pointing down on left)
    // R: A=U, B=R, C=B (pointing down on right)
    // D: A=L, B=B, C=R (pointing down at bottom)
    const U = [M + S, M];
    const L = [M + S / 2, M + H];
    const R = [M + 1.5 * S, M + H];
    const B_TL = [M, M];
    const B_TR = [M + 2 * S, M];
    const B_BOT = [M + S, M + 2 * H];

    const faceDefs = [
      { key: 'F', A: U, B: L, C: R },
      { key: 'L', A: U, B: B_TL, C: L },
      { key: 'R', A: U, B: R, C: B_TR },
      { key: 'D', A: L, B: B_BOT, C: R }
    ];

    const triCoords = [
      [[0, 0], [1 / 3, 0], [0, 1 / 3]],
      [[1 / 3, 0], [2 / 3, 0], [1 / 3, 1 / 3]],
      [[1 / 3, 0], [1 / 3, 1 / 3], [0, 1 / 3]],
      [[0, 1 / 3], [1 / 3, 1 / 3], [0, 2 / 3]],
      [[2 / 3, 0], [1, 0], [2 / 3, 1 / 3]],
      [[2 / 3, 0], [2 / 3, 1 / 3], [1 / 3, 1 / 3]],
      [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3]],
      [[1 / 3, 1 / 3], [1 / 3, 2 / 3], [0, 2 / 3]],
      [[0, 2 / 3], [1 / 3, 2 / 3], [0, 1]]
    ];

    const lerp2 = (A, B, C, u, v) => {
      const w = 1 - u - v;
      return [A[0] * w + B[0] * u + C[0] * v, A[1] * w + B[1] * u + C[1] * v];
    };

    for (const fd of faceDefs) {
      const shrunkFace = shrinkPoly([fd.A, fd.B, fd.C], 0.95);
      svg.appendChild(svgEl('polygon', {
        points: ptsAttr(shrunkFace),
        fill: '#090d16',
        stroke: '#1e293b',
        'stroke-width': 2.5,
        'stroke-linejoin': 'round'
      }));

      const [sA, sB, sC] = shrinkPoly([fd.A, fd.B, fd.C], 0.91);
      for (let idx = 0; idx < 9; idx++) {
        const raw = triCoords[idx].map(([u, v]) => lerp2(sA, sB, sC, u, v));
        const tri = shrinkPoly(raw, 0.85);
        const code = pyra.faces[fd.key][idx];
        svg.appendChild(svgEl('polygon', {
          points: ptsAttr(tri),
          fill: getPyraHex(code),
          stroke: getPyraHex(code),
          'stroke-width': 1.2,
          'stroke-linejoin': 'round'
        }));
      }
    }

    containerEl.appendChild(svg);
  }

  function createFallbackSkewb() {
    const faces = {
      U: Array(5).fill('U'), D: Array(5).fill('D'),
      F: Array(5).fill('F'), B: Array(5).fill('B'),
      R: Array(5).fill('R'), L: Array(5).fill('L')
    };
    const cycle3 = (a, b, c) => {
      const t = faces[a[0]][a[1]];
      faces[a[0]][a[1]] = faces[c[0]][c[1]];
      faces[c[0]][c[1]] = faces[b[0]][b[1]];
      faces[b[0]][b[1]] = t;
    };
    const turnCW = (base) => {
      if (base === 'R') {
        cycle3(['F',0], ['D',0], ['R',0]); cycle3(['F',3], ['D',2], ['R',4]);
        cycle3(['F',2], ['D',1], ['R',1]); cycle3(['F',4], ['D',3], ['R',3]);
      } else if (base === 'L') {
        cycle3(['F',0], ['L',0], ['D',0]); cycle3(['F',4], ['L',3], ['D',1]);
        cycle3(['F',1], ['L',2], ['D',2]); cycle3(['F',3], ['L',4], ['D',4]);
      } else if (base === 'U') {
        cycle3(['U',0], ['B',0], ['R',0]); cycle3(['U',2], ['B',1], ['R',2]);
        cycle3(['U',1], ['B',4], ['R',1]); cycle3(['U',3], ['B',2], ['R',3]);
      } else if (base === 'B') {
        cycle3(['B',0], ['D',0], ['L',0]); cycle3(['B',3], ['D',4], ['L',4]);
        cycle3(['B',2], ['D',3], ['L',1]); cycle3(['B',4], ['D',1], ['L',3]);
      }
    };
    return {
      faces,
      applyMove(move) {
        const prime = move.endsWith("'");
        const base = move.replace("'", '');
        const times = prime ? 2 : 1;
        for (let i = 0; i < times; i++) turnCW(base);
      }
    };
  }

  function renderSkewbNet(scramble, containerEl) {
    const skewb = (typeof SkewbPuzzle === 'function')
      ? new SkewbPuzzle()
      : createFallbackSkewb();

    const tokens = tokenizeMoves(scramble);
    for (const tok of tokens) {
      if (/^[RLUB]'?$/.test(tok)) {
        skewb.applyMove(tok, false);
      }
    }

    const faceSize = 84;
    const faceGap = 6;
    const pad = 5;
    const inner = faceSize - 2 * pad;
    const margin = 4;
    const width = margin * 2 + 4 * faceSize + 3 * faceGap;
    const height = margin * 2 + 3 * faceSize + 2 * faceGap;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      role: 'img',
      'aria-label': 'Sơ đồ Skewb',
      style: 'width:100%;max-width:340px;height:auto;display:block;margin:0 auto;'
    });

    const layout = [
      { f: 'U', col: 1, row: 0 },
      { f: 'L', col: 0, row: 1 },
      { f: 'F', col: 1, row: 1 },
      { f: 'R', col: 2, row: 1 },
      { f: 'B', col: 3, row: 1 },
      { f: 'D', col: 1, row: 2 }
    ];

    for (const item of layout) {
      const fx = margin + item.col * (faceSize + faceGap);
      const fy = margin + item.row * (faceSize + faceGap);

      svg.appendChild(svgEl('rect', {
        x: fx,
        y: fy,
        width: faceSize,
        height: faceSize,
        rx: 7,
        ry: 7,
        fill: '#090d16',
        stroke: '#1e293b',
        'stroke-width': 1
      }));

      const sx = fx + pad;
      const sy = fy + pad;
      const TL = [sx, sy];
      const TR = [sx + inner, sy];
      const BR = [sx + inner, sy + inner];
      const BL = [sx, sy + inner];
      const MT = [sx + inner / 2, sy];
      const MR = [sx + inner, sy + inner / 2];
      const MB = [sx + inner / 2, sy + inner];
      const ML = [sx, sy + inner / 2];

      const polys = [
        [MT, MR, MB, ML], // 0: Center diamond
        [TL, MT, ML],     // 1: TL
        [TR, MR, MT],     // 2: TR
        [BR, MB, MR],     // 3: BR
        [BL, ML, MB]      // 4: BL
      ];

      for (let i = 0; i < 5; i++) {
        const shrunk = shrinkPoly(polys[i], 0.87);
        const col = getCubeHex(skewb.faces[item.f][i]);
        svg.appendChild(svgEl('polygon', {
          points: ptsAttr(shrunk),
          fill: col,
          stroke: col,
          'stroke-width': 1.5,
          'stroke-linejoin': 'round'
        }));
      }
    }

    containerEl.appendChild(svg);
  }

  function renderSq1Net(scramble, containerEl) {
    const state = createSolvedSq1();
    const parts = (scramble || '').split('/');
    let valid = true;

    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i].trim();
      if (seg) {
        const m = /^\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/.exec(seg);
        if (!m) { valid = false; break; }
        const x = parseInt(m[1], 10);
        const y = parseInt(m[2], 10);
        state.U = rotSq1Layer(state.U, x);
        state.D = rotSq1Layer(state.D, y);
      }
      if (i < parts.length - 1) {
        if (!canSq1Slice(state.U, state.D)) { valid = false; break; }
        applySq1Slice(state);
      }
    }

    if (!valid) {
      renderNoNet(containerEl);
      return;
    }

    const svg = svgEl('svg', {
      viewBox: '0 0 260 124',
      role: 'img',
      'aria-label': 'Sơ đồ Square-1 (Trên & Dưới)',
      style: 'width:100%;max-width:260px;height:auto;display:block;margin:0 auto;'
    });

    const drawLayer = (arr, cx, cy, label) => {
      const rOuter = 44;
      const rInner = 34;

      svg.appendChild(svgEl('circle', {
        cx, cy, r: rOuter + 4,
        fill: '#090d16', stroke: '#1e293b', 'stroke-width': 1
      }));

      let idx = 0;
      while (idx < 12) {
        const id = arr[idx];
        const isCorner = arr[(idx + 1) % 12] === id && (idx === 0 || arr[idx - 1] !== id);
        const span = isCorner ? 2 : 1;
        // Start angle so index 0..5 sits on the right half (-75 deg to +105 deg? Seam at -90 / +90!)
        // Wait: index 0 starts at top (-90 deg) going CW; index 5 ends at bottom (+90 deg).
        // So the vertical seam between 11/0 (top) and 5/6 (bottom) is at -90 and +90 deg!
        const a0 = (-90 + idx * 30 + 1.5) * Math.PI / 180;
        const a1 = (-90 + (idx + span) * 30 - 1.5) * Math.PI / 180;
        const isTopPiece = id[0] === 'U';
        const faceCol = isTopPiece ? getCubeHex('U') : getCubeHex('D');
        const rimCol = isCorner ? '#38bdf8' : '#22c55e';

        const x0 = cx + rInner * Math.cos(a0);
        const y0 = cy + rInner * Math.sin(a0);
        const x1 = cx + rInner * Math.cos(a1);
        const y1 = cy + rInner * Math.sin(a1);
        const ox0 = cx + rOuter * Math.cos(a0);
        const oy0 = cy + rOuter * Math.sin(a0);
        const ox1 = cx + rOuter * Math.cos(a1);
        const oy1 = cy + rOuter * Math.sin(a1);

        // Main wedge
        const dWedge = `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${rInner} ${rInner} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
        svg.appendChild(svgEl('path', { d: dWedge, fill: faceCol }));

        // Outer ring indicator (blue = 60° corner, green = 30° edge)
        const dRim = `M ${x0.toFixed(2)} ${y0.toFixed(2)} L ${ox0.toFixed(2)} ${oy0.toFixed(2)} A ${rOuter} ${rOuter} 0 0 1 ${ox1.toFixed(2)} ${oy1.toFixed(2)} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rInner} ${rInner} 0 0 0 ${x0.toFixed(2)} ${y0.toFixed(2)} Z`;
        svg.appendChild(svgEl('path', { d: dRim, fill: rimCol }));

        idx += span;
      }

      // Seam line
      svg.appendChild(svgEl('line', {
        x1: cx, y1: cy - rOuter - 2, x2: cx, y2: cy + rOuter + 2,
        stroke: '#f43f5e', 'stroke-width': 1.5, 'stroke-dasharray': '3,2'
      }));

      const txt = svgEl('text', {
        x: cx, y: cy + rOuter + 17,
        'text-anchor': 'middle',
        fill: '#94a3b8',
        'font-size': 10,
        'font-family': 'sans-serif'
      });
      txt.textContent = label;
      svg.appendChild(txt);
    };

    drawLayer(state.U, 66, 56, 'Mặt trên (U)');
    drawLayer(state.D, 194, 56, 'Mặt dưới (D)');
    containerEl.appendChild(svg);
  }

  function renderNoNet(containerEl) {
    const note = document.createElement('div');
    note.textContent = 'Không có hình minh họa';
    note.style.cssText = 'text-align:center;padding:16px 10px;color:var(--muted,#94a3b8);font-size:0.85rem;';
    containerEl.appendChild(note);
  }

  /*************************************************************************
   * 7. PUBLIC API
   *************************************************************************/
  const NXN_SIZE_MAP = {
    '2x2': 2,
    '3x3': 3,
    '4x4': 4,
    '5x5': 5,
    '6x6': 6,
    '7x7': 7,
    'mirror2': 2,
    'mirror': 3
  };

  window.RubikScramble = {
    puzzles: PUZZLES.map(p => ({ id: p.id, name: p.name })),

    types(puzzleId) {
      const list = SCRAMBLE_TYPES[puzzleId] || SCRAMBLE_TYPES['3x3'];
      return list.map(item => ({ id: item.id, name: item.name }));
    },

    generate(puzzleId, typeId) {
      if (NXN_SIZE_MAP[puzzleId]) {
        return generateNxN(puzzleId, typeId);
      }
      switch (puzzleId) {
        case 'pyraminx': return generatePyraminx();
        case 'skewb': return generateSkewb();
        case 'megaminx': return generateMegaminx();
        case 'sq1': return generateSq1();
        case 'clock': return generateClock();
        default: return generateNxN('3x3', typeId);
      }
    },

    renderNet(puzzleId, scramble, containerEl, opts) {
      if (!containerEl) return;
      containerEl.innerHTML = '';
      const n = NXN_SIZE_MAP[puzzleId];
      if (n) {
        const isMirror = puzzleId === 'mirror' || puzzleId === 'mirror2';
        renderNxNNet(n, scramble || '', containerEl, isMirror);
        return;
      }
      if (puzzleId === 'pyraminx') {
        renderPyraminxNet(scramble || '', containerEl);
        return;
      }
      if (puzzleId === 'skewb') {
        renderSkewbNet(scramble || '', containerEl);
        return;
      }
      if (puzzleId === 'sq1') {
        renderSq1Net(scramble || '', containerEl);
        return;
      }
      renderNoNet(containerEl);
    }
  };
})();
