/**
 * Hits on the puzzle board: captured pieces burst, squares flash, a word pops up. Drawn on
 * a canvas over the board that never takes clicks; the game does not wait for any of it.
 */
import type { PieceSymbol, Square } from 'chess.js'
import type { Side } from '../board/game.ts'

/** The canvas reaches this far over each edge, as a share of the board. */
export const FX_MARGIN = 0.15
const SPRITE = 128
const NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

interface Shard {
  image: HTMLCanvasElement | null
  sx: number
  sy: number
  cut: number
  x: number
  y: number
  vx: number
  vy: number
  turn: number
  size: number
  age: number
  life: number
}
interface Ring {
  x: number
  y: number
  age: number
  power: number
  color: string
}

const between = (a: number, b: number) => a + Math.random() * (b - a)

export class BoardFx {
  private readonly canvas: HTMLCanvasElement
  private readonly g: CanvasRenderingContext2D
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly sprites = new Map<string, HTMLCanvasElement>()
  private shards: Shard[] = []
  private rings: Ring[] = []
  private word: { text: string; big: boolean; age: number; color: string } | null = null
  private request = 0
  private last = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.g = canvas.getContext('2d')!
  }

  /** A correct move lands on `square`; `piece` was captured there (or is the mated king). */
  hit(square: Square, view: Side, piece?: { type: PieceSymbol; color: Side }, power = 1): void {
    const [x, y] = center(square, view)
    this.rings.push({ x, y, age: 0, power, color: this.color('--league') })
    if (!this.calm) {
      for (let i = 0; i < 8 + power * 10; i++) this.spark(x, y, power)
      if (piece)
        void this.sprite(piece).then((image) => {
          if (image) this.burst(image, x, y, power)
        })
    }
    this.start()
  }

  wrong(square: Square, view: Side): void {
    const [x, y] = center(square, view)
    this.rings.push({ x, y, age: 0, power: 0.8, color: this.color('--loss') })
    this.start()
  }

  /** A word over the board, e.g. "Checkmate!". */
  say(text: string, big = false): void {
    this.word = { text, big, age: 0, color: this.color('--league') }
    this.start()
  }

  private color(name: string) {
    return getComputedStyle(this.canvas).getPropertyValue(name).trim()
  }

  private spark(x: number, y: number, power: number) {
    const a = between(0, 2 * Math.PI)
    const v = between(0.1, 0.55) * (0.7 + power * 0.4)
    this.shards.push({
      image: null,
      sx: 0,
      sy: 0,
      cut: 0,
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 0.15,
      turn: 0,
      size: between(0.006, 0.015),
      age: 0,
      life: between(0.25, 0.6),
    })
  }

  private burst(image: HTMLCanvasElement, x: number, y: number, power: number) {
    const n = 5
    const cut = SPRITE / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const dx = (i + 0.5) / n - 0.5
        const dy = (j + 0.5) / n - 0.5
        this.shards.push({
          image,
          sx: i * cut,
          sy: j * cut,
          cut,
          x: x + dx / 8,
          y: y + dy / 8,
          vx: dx * between(0.5, 1.2) * (0.6 + power * 0.5),
          vy: dy * between(0.4, 1) - between(0.1, 0.45) * (0.6 + power * 0.4),
          turn: between(-9, 9),
          size: 1 / 8 / n,
          age: 0,
          life: between(0.5, 0.85),
        })
      }
  }

  /** The piece as the player's piece set draws it, read from the style sheet. */
  private async sprite({ type, color }: { type: PieceSymbol; color: Side }) {
    const wrap = document.createElement('div')
    wrap.className = 'cg-wrap'
    wrap.hidden = true
    const piece = wrap.appendChild(document.createElement('piece'))
    piece.className = `${NAMES[type]} ${color}`
    this.canvas.after(wrap)
    const url = /url\("?(.*?)"?\)/.exec(getComputedStyle(piece).backgroundImage)?.[1]
    wrap.remove()
    if (!url) return null
    const known = this.sprites.get(url)
    if (known) return known
    const image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch {
      return null
    }
    const sprite = document.createElement('canvas')
    sprite.width = sprite.height = SPRITE
    sprite.getContext('2d')!.drawImage(image, 0, 0, SPRITE, SPRITE)
    this.sprites.set(url, sprite)
    return sprite
  }

  private start() {
    if (this.request) return
    this.last = performance.now()
    this.request = requestAnimationFrame(this.frame)
  }

  private readonly frame = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000)
    this.last = now
    for (const s of this.shards) {
      s.age += dt
      s.vy += 1.6 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    for (const r of this.rings) r.age += dt
    if (this.word && (this.word.age += dt) > 0.85) this.word = null
    this.shards = this.shards.filter((s) => s.age < s.life)
    this.rings = this.rings.filter((r) => r.age < 0.45)
    this.draw()
    const busy = this.shards.length > 0 || this.rings.length > 0 || this.word !== null
    this.request = busy ? requestAnimationFrame(this.frame) : 0
  }

  private draw() {
    const { g, canvas } = this
    const scale = Math.min(2, devicePixelRatio)
    const width = Math.round(canvas.clientWidth * scale)
    if (canvas.width !== width) canvas.width = canvas.height = width
    const board = width / (1 + 2 * FX_MARGIN)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, width, width)
    // One unit = the board, its top left corner is the origin.
    g.setTransform(board, 0, 0, board, FX_MARGIN * board, FX_MARGIN * board)
    for (const r of this.rings) {
      const t = r.age / 0.45
      g.globalAlpha = (1 - t) * 0.9
      g.strokeStyle = r.color
      g.lineWidth = 0.022 * r.power * (1 - t) + 0.002
      g.beginPath()
      g.arc(r.x, r.y, 0.05 + (1 - (1 - t) ** 3) * 0.13 * r.power, 0, 2 * Math.PI)
      g.stroke()
    }
    const spark = this.shards.length ? this.color('--gold') : ''
    for (const s of this.shards) {
      g.globalAlpha = Math.min(1, ((s.life - s.age) / s.life) * 2)
      if (s.image) {
        g.save()
        g.translate(s.x, s.y)
        g.rotate(s.turn * s.age)
        g.drawImage(s.image, s.sx, s.sy, s.cut, s.cut, -s.size / 2, -s.size / 2, s.size, s.size)
        g.restore()
      } else {
        g.fillStyle = spark
        g.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
      }
    }
    if (this.word) this.drawWord(board, this.word)
    g.globalAlpha = 1
  }

  private drawWord(board: number, word: NonNullable<BoardFx['word']>) {
    const { g } = this
    const inn = Math.min(1, word.age / 0.1)
    const zoom = this.calm ? 1 : 1.5 - 0.5 * inn
    g.save()
    g.globalAlpha = inn * Math.min(1, (0.85 - word.age) * 5)
    // Text is measured in pixels: browsers do not draw fonts smaller than a pixel.
    g.scale(1 / board, 1 / board)
    g.translate(board / 2, board * (word.big ? 0.5 : 0.14))
    g.scale(zoom, zoom)
    g.font = `850 ${board * (word.big ? 0.13 : 0.075)}px 'Geist Variable', sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = board * (word.big ? 0.03 : 0.018)
    g.strokeStyle = word.color
    g.strokeText(word.text, 0, 0)
    g.fillStyle = 'white'
    g.fillText(word.text, 0, 0)
    g.restore()
  }
}

/** Middle of a square, 0..1 from the top left of the board as the player sees it. */
function center(square: Square, view: Side): [x: number, y: number] {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return view === 'white'
    ? [(file + 0.5) / 8, (7.5 - rank) / 8]
    : [(7.5 - file) / 8, (rank + 0.5) / 8]
}
