/**
 * Our own piece sets, drawn here from scratch as SVG (100 × 100, ground at y = 88).
 * Output: src/board/pieces/<set>/<w|b><P|N|B|R|Q|K>.svg and pieces.gen.css.
 * Run after changes: node scripts/gen-pieces.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'

const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
const LETTER = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' }
const svg = (body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`
const pts = (list) => list.map(([x, y]) => `${x},${y}`).join(' ')

// --- Pixel: 16 × 16 sprites, shaded automatically -----------------------------
const SPRITES = {
  pawn: [
    '................',
    '................',
    '................',
    '......####......',
    '.....#oooo#.....',
    '.....#oooo#.....',
    '.....#oooo#.....',
    '......#oo#......',
    '.....#oooo#.....',
    '......#oo#......',
    '......#oo#......',
    '.....#oooo#.....',
    '....#oooooo#....',
    '...#oooooooo#...',
    '...##########...',
    '................',
  ],
  rook: [
    '................',
    '..###.####.###..',
    '..#o#.#oo#.#o#..',
    '..#o###oo###o#..',
    '..#oooooooooo#..',
    '...#oooooooo#...',
    '....#oooooo#....',
    '....#oooooo#....',
    '....#oooooo#....',
    '....#oooooo#....',
    '....#oooooo#....',
    '...#oooooooo#...',
    '..#oooooooooo#..',
    '..#oooooooooo#..',
    '..############..',
    '................',
  ],
  knight: [
    '................',
    '.......##.......',
    '......#o#.......',
    '.....#ooo##.....',
    '....#o#oooo#....',
    '...#oooooooo#...',
    '..#oooo##ooo#...',
    '..#ooo#.#ooo#...',
    '...###..#ooo#...',
    '.......#oooo#...',
    '......#ooooo#...',
    '.....#oooooo#...',
    '....#oooooooo#..',
    '...#ooooooooo#..',
    '...###########..',
    '................',
  ],
  bishop: [
    '................',
    '.......##.......',
    '......#oo#......',
    '.......##.......',
    '......#oo#......',
    '.....#oo#o#.....',
    '....#oo#ooo#....',
    '....#o#oooo#....',
    '....#oooooo#....',
    '.....#oooo#.....',
    '......#oo#......',
    '.....#oooo#.....',
    '....#oooooo#....',
    '...#oooooooo#...',
    '...##########...',
    '................',
  ],
  queen: [
    '................',
    '..#...#..#...#..',
    '.#o#.#o##o#.#o#.',
    '..#o#oooooo#o#..',
    '..#oooooooooo#..',
    '...#oooooooo#...',
    '....#oooooo#....',
    '....#oooooo#....',
    '.....#oooo#.....',
    '.....#oooo#.....',
    '....#oooooo#....',
    '...#oooooooo#...',
    '..#oooooooooo#..',
    '..#oooooooooo#..',
    '..############..',
    '................',
  ],
  king: [
    '.......##.......',
    '......#oo#......',
    '.....##oo##.....',
    '.....#oooo#.....',
    '.....##oo##.....',
    '......#oo#......',
    '...####oo####...',
    '..#oooooooooo#..',
    '..#oooooooooo#..',
    '...#oooooooo#...',
    '....#oooooo#....',
    '....#oooooo#....',
    '...#oooooooo#...',
    '..#oooooooooo#..',
    '..############..',
    '................',
  ],
}
const PIXEL = {
  white: { fill: '#f1f1f1', light: '#ffffff', shade: '#c4c4c4', line: '#1b1b1b' },
  black: { fill: '#41414c', light: '#6f6f80', shade: '#26262d', line: '#0a0a0d' },
}
function pixel(role, color) {
  const rows = SPRITES[role]
  const c = PIXEL[color]
  const at = (x, y) => rows[y]?.[x] ?? '.'
  let out = ''
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const ch = at(x, y)
      if (ch === '.') continue
      let fill = c.line
      if (ch === 'o') {
        if (at(x + 1, y) === '#' || at(x, y + 1) === '#') fill = c.shade
        else if (at(x - 1, y) === '#' || at(x, y - 1) === '#') fill = c.light
        else fill = c.fill
      }
      out += `<rect x="${x * 6.25}" y="${y * 6.25 + 3}" width="6.3" height="6.3" fill="${fill}"/>`
    }
  return svg(`<g shape-rendering="crispEdges">${out}</g>`)
}

// --- Bauhaus: flat primitives with a red (white) or yellow (black) accent ----
const BAUHAUS = {
  white: { main: '#f2ede3', line: '#151515', accent: '#d6452f' },
  black: { main: '#262a33', line: '#05070a', accent: '#f2b632' },
}
function bauhaus(role, color) {
  const { main, line, accent } = BAUHAUS[color]
  const s = `stroke="${line}" stroke-width="3" stroke-linejoin="round"`
  const m = `fill="${main}" ${s}`
  const a = `fill="${accent}" ${s}`
  const base = `<rect x="22" y="80" width="56" height="9" rx="2" ${a}/>`
  const parts = {
    pawn: `<polygon points="32,80 68,80 50,40" ${m}/><circle cx="50" cy="32" r="12" ${m}/><circle cx="50" cy="32" r="4" fill="${accent}"/>`,
    rook: `<rect x="32" y="34" width="36" height="46" ${m}/><rect x="29" y="20" width="11" height="15" ${m}/><rect x="44.5" y="20" width="11" height="15" ${m}/><rect x="60" y="20" width="11" height="15" ${m}/><rect x="32" y="52" width="36" height="7" ${a}/>`,
    bishop: `<polygon points="40,74 60,74 64,80 36,80" ${m}/><ellipse cx="50" cy="50" rx="15" ry="24" ${m}/><line x1="57" y1="36" x2="44" y2="54" stroke="${accent}" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="20" r="5.5" ${a}/>`,
    knight: `<polygon points="32,80 35,58 24,52 27,40 42,24 46,11 56,19 70,30 72,80" ${m}/><polygon points="56,19 70,30 72,62 65,62 63,35 53,27" fill="${accent}"/><circle cx="47" cy="34" r="4" fill="${accent}"/>`,
    queen: `<polygon points="34,80 66,80 60,36 40,36" ${m}/><polygon points="30,36 35,17 43,30 50,10 57,30 65,17 70,36" ${m}/><rect x="38" y="50" width="24" height="7" ${a}/><circle cx="35" cy="17" r="3.5" fill="${accent}"/><circle cx="50" cy="10" r="3.5" fill="${accent}"/><circle cx="65" cy="17" r="3.5" fill="${accent}"/>`,
    king: `<polygon points="34,80 66,80 62,36 38,36" ${m}/><rect x="35" y="26" width="30" height="11" ${m}/><rect x="45.5" y="3" width="9" height="24" ${a}/><rect x="39" y="9" width="22" height="8" ${a}/><rect x="38" y="50" width="24" height="7" ${a}/>`,
  }
  return svg(parts[role] + base)
}

// --- Knubbel: chubby cartoon pieces with big eyes -----------------------------
const KNUBBEL = {
  white: { light: '#fffdf6', dark: '#dccdb1', line: '#2a2118' },
  black: { light: '#7a7a82', dark: '#202024', line: '#0b0b0d' },
}
function knubbel(role, color) {
  const c = KNUBBEL[color]
  const defs = `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="38" cy="30" r="70"><stop offset="0" stop-color="${c.light}"/><stop offset="1" stop-color="${c.dark}"/></radialGradient>`
  const st = `fill="url(#g)" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"`
  const eyes = (y, dx = 6.5, x = 50) =>
    [x - dx, x + dx]
      .map(
        (ex) =>
          `<circle cx="${ex}" cy="${y}" r="5.2" fill="#fff" stroke="${c.line}" stroke-width="1.6"/><circle cx="${ex + 1.4}" cy="${y + 0.6}" r="2.6" fill="#111"/><circle cx="${ex + 2.2}" cy="${y - 0.6}" r="0.9" fill="#fff"/>`,
      )
      .join('')
  const foot = `<rect x="22" y="78" width="56" height="11" rx="5.5" ${st}/>`
  const bell = (w = 16) =>
    `<path d="M${50 - w - 8} 80 C${50 - w - 6} 66 ${50 - w} 60 ${50 - w + 4} 58 L${50 + w - 4} 58 C${50 + w} 60 ${50 + w + 6} 66 ${50 + w + 8} 80 Z" ${st}/>`
  const parts = {
    pawn: `${bell(14)}<circle cx="50" cy="42" r="17" ${st}/>${eyes(41)}`,
    rook: `<path d="M30 80 L33 36 L67 36 L70 80 Z" ${st}/><path d="M27 38 L27 22 L37 22 L37 28 L45 28 L45 22 L55 22 L55 28 L63 28 L63 22 L73 22 L73 38 Z" ${st}/>${eyes(54)}`,
    bishop: `${bell(13)}<ellipse cx="50" cy="40" rx="15" ry="21" ${st}/><circle cx="50" cy="15" r="5" ${st}/><path d="M56 25 L46 37" stroke="${c.line}" stroke-width="3" stroke-linecap="round"/>${eyes(46, 6)}`,
    knight: `${bell(14)}<path d="M33 62 C28 48 32 32 42 25 L44 11 L53 21 C66 22 78 32 79 46 C80 55 72 59 64 55 L58 52 C57 57 60 61 63 64 Z" ${st}/><path d="M42 25 C35 32 32 42 33 54" fill="none" stroke="${c.line}" stroke-width="2.4" stroke-linecap="round"/><circle cx="73" cy="47" r="1.8" fill="${c.line}"/>${eyes(35, 0, 58)}`,
    queen: `${bell(16)}<circle cx="50" cy="45" r="16" ${st}/><path d="M34 32 L36 22 L43 28 L50 18 L57 28 L64 22 L66 32 Z" ${st}/>${[
      [36, 20],
      [50, 15],
      [64, 20],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.2" ${st}/>`)
      .join('')}${eyes(45)}`,
    king: `${bell(16)}<circle cx="50" cy="47" r="16" ${st}/><rect x="36" y="25" width="28" height="10" rx="4" ${st}/><path d="M47 4 h6 v6 h6 v6 h-6 v10 h-6 v-10 h-6 v-6 h6 Z" ${st}/>${eyes(47)}`,
  }
  return svg(parts[role] + foot, defs)
}

// --- Kristall: low-poly gems with hard-edged bands and facet lines ------------
const KRISTALL = {
  white: ['#ffffff', '#dfe7f5', '#b9c8e4', '#93a6cc', '#4d5d80'],
  black: ['#8b6fb8', '#5c4590', '#3b2a66', '#241843', '#0e0820'],
}
const GEMS = {
  pawn: [
    [30, 88],
    [70, 88],
    [64, 76],
    [56, 70],
    [60, 60],
    [62, 48],
    [56, 38],
    [50, 34],
    [44, 38],
    [38, 48],
    [40, 60],
    [44, 70],
    [36, 76],
  ],
  rook: [
    [28, 88],
    [72, 88],
    [68, 78],
    [64, 74],
    [64, 36],
    [70, 34],
    [70, 18],
    [62, 18],
    [62, 26],
    [55, 26],
    [55, 18],
    [45, 18],
    [45, 26],
    [38, 26],
    [38, 18],
    [30, 18],
    [30, 34],
    [36, 36],
    [36, 74],
    [32, 78],
  ],
  knight: [
    [30, 88],
    [72, 88],
    [70, 60],
    [66, 40],
    [58, 26],
    [52, 12],
    [48, 24],
    [38, 30],
    [26, 44],
    [28, 54],
    [38, 52],
    [44, 50],
    [36, 70],
    [32, 78],
  ],
  bishop: [
    [32, 88],
    [68, 88],
    [62, 78],
    [56, 74],
    [62, 62],
    [64, 46],
    [56, 30],
    [52, 24],
    [55, 18],
    [50, 11],
    [45, 18],
    [48, 24],
    [44, 30],
    [36, 46],
    [38, 62],
    [44, 74],
    [38, 78],
  ],
  queen: [
    [30, 88],
    [70, 88],
    [64, 76],
    [60, 50],
    [72, 20],
    [60, 36],
    [56, 14],
    [50, 34],
    [44, 14],
    [40, 36],
    [28, 20],
    [40, 50],
    [36, 76],
  ],
  king: [
    [30, 88],
    [70, 88],
    [64, 76],
    [60, 40],
    [66, 32],
    [56, 28],
    [56, 22],
    [62, 22],
    [62, 14],
    [56, 14],
    [56, 5],
    [44, 5],
    [44, 14],
    [38, 14],
    [38, 22],
    [44, 22],
    [44, 28],
    [34, 32],
    [40, 40],
    [36, 76],
  ],
}
function kristall(role, color) {
  const c = KRISTALL[color]
  const poly = GEMS[role]
  const stops = c
    .flatMap((col, i) => [
      `<stop offset="${(i / c.length).toFixed(2)}" stop-color="${col}"/>`,
      `<stop offset="${((i + 1) / c.length).toFixed(2)}" stop-color="${col}"/>`,
    ])
    .join('')
  const defs = `<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="24" y1="6" x2="80" y2="92">${stops}</linearGradient><clipPath id="c"><polygon points="${pts(poly)}"/></clipPath>`
  const cx = 50
  const cy = 58
  const facets = poly
    .filter((_, i) => i % 2 === 0)
    .map(([x, y]) => `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`)
    .join('')
  const line = color === 'white' ? '#3a4766' : '#05020c'
  // The outlines are drawn slim; widen them by a quarter around the centre.
  return svg(
    `<g transform="translate(-12.5 0) scale(1.25 1)"><polygon points="${pts(poly)}" fill="url(#g)"/><g clip-path="url(#c)" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2">${facets}</g><polygon points="${pts(poly)}" fill="none" stroke="${line}" stroke-width="2.4" stroke-linejoin="round"/></g>`,
    defs,
  )
}

// --- Chips: board-game tokens with the piece symbol --------------------------
const GLYPH = { pawn: '♟', knight: '♞', bishop: '♝', rook: '♜', queen: '♛', king: '♚' }
const CHIPS = {
  white: { rim: '#efe9dd', dash: '#c43b3b', face: '#fffaf0', glyph: '#1e1e1e', line: '#5b5246' },
  black: { rim: '#2a2a2e', dash: '#e6b422', face: '#3a3a40', glyph: '#f4f4f4', line: '#000' },
}
function chips(role, color) {
  const c = CHIPS[color]
  const dashes = Array.from(
    { length: 8 },
    (_, i) =>
      `<rect x="46" y="9" width="8" height="10" rx="1.5" fill="${c.dash}" transform="rotate(${i * 45} 50 50)"/>`,
  ).join('')
  return svg(
    `<circle cx="50" cy="52" r="41" fill="#000" opacity="0.25"/><circle cx="50" cy="50" r="41" fill="${c.rim}" stroke="${c.line}" stroke-width="2"/>${dashes}<circle cx="50" cy="50" r="29" fill="${c.face}" stroke="${c.line}" stroke-width="1.5"/><text x="50" y="51" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI Symbol, DejaVu Sans, Noto Sans Symbols 2, sans-serif" font-size="40" fill="${c.glyph}">${GLYPH[role]}&#xFE0E;</text>`,
  )
}

// --- Weich: rounded pieces, bold outline, two-tone shading (light left, shade right) ---
const WEICH = {
  white: { light: '#ffffff', main: '#f3f1ec', shade: '#d3cec4', line: '#363431' },
  black: { light: '#7d7a77', main: '#5e5b58', shade: '#43403d', line: '#1b1a19' },
}
const WEICH_BASE = '<rect x="24" y="75" width="52" height="13" rx="6"/>'
const WEICH_COLLAR = (y) => `<rect x="35" y="${y}" width="30" height="7" rx="3.5"/>`
const WEICH_SHAPES = {
  pawn: [
    '<path d="M39 50 C39 62 30 67 28 75 L72 75 C70 67 61 62 61 50 Z"/>',
    WEICH_COLLAR(45),
    '<circle cx="50" cy="31" r="13"/>',
  ],
  rook: [
    '<path d="M35 75 L38 41 L62 41 L65 75 Z"/>',
    '<path d="M30 42 L30 20 Q30 18 32 18 L38 18 Q40 18 40 20 L40 26 L45 26 L45 20 Q45 18 47 18 L53 18 Q55 18 55 20 L55 26 L60 26 L60 20 Q60 18 62 18 L68 18 Q70 18 70 20 L70 42 Z"/>',
  ],
  bishop: [
    '<path d="M40 75 C42 67 44 63 44 57 L56 57 C56 63 58 67 60 75 Z"/>',
    WEICH_COLLAR(51),
    '<path d="M50 17 C39 25 34 35 37 45 C39 50 61 50 63 45 C66 35 61 25 50 17 Z"/>',
    '<circle cx="50" cy="13" r="5"/>',
  ],
  knight: [
    '<path d="M31 75 C29 64 34 57 41 51 C36 53 31 57 26 55 C20 51 21 44 26 38 C31 31 38 24 42 18 L44 9 L51 16 C64 17 75 29 75 48 C75 60 71 68 69 75 Z"/>',
  ],
  queen: [
    '<path d="M37 75 C39 64 42 56 42 49 L58 49 C58 56 61 64 63 75 Z"/>',
    WEICH_COLLAR(43),
    '<path d="M35 44 L27 23 L38 32 L41 15 L47 30 L50 11 L53 30 L59 15 L62 32 L73 23 L65 44 Z"/>',
    ...[
      [27, 22],
      [41, 14],
      [50, 10],
      [59, 14],
      [73, 22],
    ].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4"/>`),
  ],
  king: [
    '<path d="M37 75 C39 64 42 56 42 49 L58 49 C58 56 61 64 63 75 Z"/>',
    WEICH_COLLAR(43),
    '<path d="M36 44 C30 36 32 25 41 25 C46 25 48 29 50 32 C52 29 54 25 59 25 C68 25 70 36 64 44 Z"/>',
    '<path d="M47 4 h6 v6 h6 v6 h-6 v12 h-6 v-12 h-6 v-6 h6 Z"/>',
  ],
}
function weich(role, color) {
  const c = WEICH[color]
  const defs = `<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="22" y1="0" x2="78" y2="0"><stop offset="0" stop-color="${c.light}"/><stop offset="0.5" stop-color="${c.main}"/><stop offset="0.6" stop-color="${c.main}"/><stop offset="0.61" stop-color="${c.shade}"/><stop offset="1" stop-color="${c.shade}"/></linearGradient>`
  const details = {
    knight: `<circle cx="45" cy="29" r="3" fill="${c.line}"/><circle cx="27.5" cy="46" r="1.8" fill="${c.line}"/><path d="M52 17 C63 21 70 32 70 48" fill="none" stroke="${color === 'white' ? c.shade : c.light}" stroke-width="3" stroke-linecap="round"/>`,
    bishop: `<path d="M56 26 L47 38" stroke="${c.line}" stroke-width="3.5" stroke-linecap="round"/>`,
  }
  return svg(
    `<g transform="translate(-6 -8.5) scale(1.12 1.1)"><g fill="url(#g)" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round">${WEICH_BASE}${WEICH_SHAPES[role].join('')}</g>${details[role] ?? ''}</g>`,
    defs,
  )
}

const SETS = { weich, pixel, bauhaus, knubbel, kristall, chips }

const rules = []
for (const [set, draw] of Object.entries(SETS)) {
  const dir = new URL(`../src/board/pieces/${set}/`, import.meta.url)
  mkdirSync(dir, { recursive: true })
  for (const color of ['white', 'black'])
    for (const role of ROLES) {
      const file = `${color[0]}${LETTER[role]}.svg`
      writeFileSync(new URL(file, dir), draw(role, color) + '\n')
      rules.push(
        `:root[data-pieces='${set}'] .cg-wrap:not(.piece-sample) piece.${role}.${color},\n.pieces-${set} piece.${role}.${color} {\n  background-image: url('./${set}/${file}');\n}`,
      )
    }
}
writeFileSync(
  new URL('../src/board/pieces/pieces.gen.css', import.meta.url),
  `/* Generated by scripts/gen-pieces.mjs – do not edit. */\n${rules.join('\n')}\n`,
)
console.log(`${Object.keys(SETS).length} sets written`)
