# RubikLab Shared Contract

Project root: `C:\Users\doant\.gemini\antigravity\scratch\rubiklab\`
Local server URL: `http://localhost:8765/index.html`

- All new JS files are classic scripts loaded after the inline scripts. **Each must be wrapped in an IIFE** `(function(){ 'use strict'; ... })();` — top-level `const/let/class` in classic scripts share one global scope, so redeclaring e.g. `COLORS` or `NxNCube` throws and kills the file. Expose only: `window.RubikScramble`, `window.RubikTimer`, `window.RubikAlgs`, `window.RubikBackground`. Globals from index.html usable by name at call time: `NxNCube`, `PyraminxPuzzle`, `SkewbPuzzle`, `COLORS`, `PYRA_COLORS`.
- Mount points: `#view-timer` (timer worker), `#view-algs` (algs worker), `#btnBackground` + `#bgPanelMount` (background worker). Listen to `rubiklab:viewchange` for show/hide.
- localStorage keys prefixed `rubiklab.`; background images go in IndexedDB `rubiklab-bg`.
- UI language Vietnamese; dark theme using existing CSS vars (`--bg --panel --panel-2 --border --text --muted --accent --accent-2 --success --warning --danger --radius`). Panels/cards should use semi-transparent backgrounds (e.g. `rgba(19,26,42,.82)` + `backdrop-filter: blur`) so a custom background shows through.
- Puzzle IDs (shared by solver, scramble, timer): `2x2, 3x3, 4x4, 5x5, 6x6, 7x7, mirror2, mirror (=mirror 3x3), pyraminx, skewb, megaminx, sq1, clock`.
- `RubikScramble` API:
  - `RubikScramble.puzzles` → array `{id, name}` in the order above.
  - `RubikScramble.types(puzzleId)` → array `{id, name}` (first = default).
  - `RubikScramble.generate(puzzleId, typeId)` → scramble string (moves separated by spaces; megaminx may contain `\n` line breaks).
  - `RubikScramble.renderNet(puzzleId, scramble, containerEl, opts?)` → draws an SVG net of the scrambled state into containerEl (replacing content); for puzzles without image it renders a small "Không có hình minh họa" note.
- `RubikLabAPI` (defined in index.html): `showView(view)`, and (added by puzzles worker) `switchPuzzle(type)`, `previewAlg(seq, puzzleType='3x3')` → switches to solver view, sets puzzle, resets, applies inverse of seq silently, loads seq as the solution in the step player (so user presses ▶ to watch the alg solve the case).
