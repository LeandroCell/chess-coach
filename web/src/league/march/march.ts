/**
 * The march: a small 3D scene beside the puzzle board, drawn on a 2D canvas. It only shows
 * what happened on the board; the player never waits for it. Events queue up, and the more
 * are waiting, the faster it plays.
 */
import type { AttackId, League } from '../leagues.ts'
import { pieceUrl, type PieceImage } from '../pieceArt.ts'
import {
  ENEMIES,
  enemyFile,
  enemyPiece,
  enemyRow,
  isBoss,
  PATH,
  stationOf,
  waitFile,
  waitRow,
} from './layout.ts'

type Color = readonly number[]
type Point = readonly [x: number, y: number, z: number]

const { sin, cos, min, max, random, PI, exp, hypot, floor } = Math
const between = (a: number, b: number) => a + random() * (b - a)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mix = (a: Color, b: Color, t: number): Color => a.map((v, i) => lerp(v, b[i], t))
const css = (c: Color, alpha = 1) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha})`
const hex = (h: string): Color => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const WHITE: Color = [255, 255, 255]
const BLACK: Color = [0, 0, 0]
const RED: Color = [255, 70, 60]

/** Colours of the stations: sky, horizon, void, light square, dark square, accent. */
const WORLDS = [
  ['#3b0d16', '#ff8a2b', '#12040a', '#c9793f', '#6b2f1c', '#ffb02e'],
  ['#0b1140', '#57c8ff', '#040616', '#6f93d8', '#2b3c86', '#6fe0ff'],
  ['#06281f', '#b7ff4a', '#020f0c', '#5fae5c', '#1f5a3d', '#c6ff4f'],
  ['#2c0640', '#ff4fb0', '#100218', '#c65aa8', '#5f2269', '#ff7ac6'],
  ['#052a3a', '#ffd84a', '#021018', '#d7b352', '#7a5a22', '#ffe266'],
  ['#1a0000', '#ff2d2d', '#080000', '#b04040', '#4d1216', '#ff5a4a'],
].map((world) => world.map(hex))
/** The last station of every league: bright, where the black king waits. */
const THRONE = ['#0a0420', '#f3e9ff', '#04010c', '#cfc4ee', '#5a4a94', '#ffcf4a'].map(hex)

const worldOf = (league: number, station: number) =>
  station === 6 ? THRONE : WORLDS[(station + league) % WORLDS.length]

interface Figure {
  image: PieceImage
  x: number
  y: number
  z: number
  size: number
  /** Squash and stretch. */
  sx: number
  sy: number
  turn: number
  /** Enemies: number in the march; undefined for the player and helpers. */
  k?: number
  dead?: boolean
}

interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  size: number
  color: Color
  /** Shards of a piece: the image and its cut-out. */
  shard?: { image: HTMLCanvasElement; x: number; y: number; size: number; turn: number }
}

interface Tween {
  t: number
  duration: number
  step: (t: number) => void
  done: () => void
}

const SPRITE = 192
const ATTACKS: readonly Exclude<AttackId, 'any'>[] = [
  'slam',
  'fork',
  'crush',
  'spear',
  'reveal',
  'pin',
]

export class March {
  private readonly canvas: HTMLCanvasElement
  private readonly g: CanvasRenderingContext2D
  private readonly league: League
  private readonly leagueIndex: number
  /** Reduced motion: only the moves themselves, no shaking and no flying squares. */
  private readonly calm: boolean
  private readonly sprites = new Map<PieceImage, HTMLCanvasElement>()
  private readonly observer: ResizeObserver
  private readonly foes: Figure[]
  private readonly hero: Figure
  private helpers: Figure[] = []
  private particles: Particle[] = []
  private waves: { x: number; y: number; size: number; t: number }[] = []
  private rays: { a: Point; b: Point; width: number; life: number; full: number; jag: number }[] =
    []
  private tweens: Tween[] = []
  private queue: Promise<void> = Promise.resolve()
  private waiting = 0
  private alive = true
  private request = 0
  private last = 0
  private now = 0
  private shake = 0
  private k: number
  private run = 0
  private palette: readonly Color[]
  private width = 1
  private height = 1
  private focal = 1
  private readonly cam = { x: 0, y: 0, yaw: 0 }
  private readonly goal = { x: 0, y: 0, yaw: 0 }
  private eye = { x: 0, y: 0, cos: 1, sin: 0 }

  constructor(canvas: HTMLCanvasElement, league: League, leagueIndex: number, beaten: number) {
    this.canvas = canvas
    // Drawn on the CPU: the many small shapes are slow on the GPU, which games may need.
    this.g = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
    this.league = league
    this.leagueIndex = leagueIndex
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.k = min(beaten, ENEMIES - 1)
    this.palette = worldOf(leagueIndex, stationOf(this.k))
    this.foes = Array.from({ length: ENEMIES }, (_, k) => {
      const boss = isBoss(k)
      const piece = enemyPiece(k, league.stations[stationOf(k)].boss)
      const size = k === ENEMIES - 1 ? 4.2 : boss ? 2.8 : 1.45
      return { ...figure(`b${piece}`, enemyFile(k), enemyRow(k), size), k, dead: k < this.k }
    })
    this.hero = figure(`w${league.piece}`, waitFile(this.k), waitRow(this.k), 1.45)
    this.aim()
    Object.assign(this.cam, this.goal)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.resize()
    void this.load().then(() => {
      if (this.alive) this.request = requestAnimationFrame(this.frame)
    })
  }

  destroy(): void {
    this.alive = false
    this.observer.disconnect()
    cancelAnimationFrame(this.request)
  }

  /** The puzzle was solved: the next enemy falls. `run` = clean puzzles in a row. */
  hit(run: number): void {
    this.enqueue(() => this.beat(run))
  }

  /** A wrong move: the enemy jumps at the player. It still needs only one hit. */
  miss(): void {
    this.enqueue(() => this.struck())
  }

  /** The league is finished: the player's piece becomes the next one. */
  promote(): void {
    this.enqueue(() => this.transform())
  }

  private enqueue(event: () => Promise<void>) {
    this.waiting++
    this.queue = this.queue.then(event).then(() => {
      this.waiting--
    })
  }

  // --- events ---

  private async beat(run: number) {
    const foe = this.foes[this.k]
    this.run = run
    const attack = this.league.stations[stationOf(this.k)].attack
    await this.attack(attack === 'any' ? ATTACKS[this.k % ATTACKS.length] : attack, foe)
    foe.dead = true
    const boss = isBoss(this.k)
    this.shatter(foe, boss ? 9 : 5)
    this.sparks(foe.x, foe.y, foe.size / 2, boss ? 50 : 14 + min(run, 10) * 2, this.palette[5])
    this.waves.push({ x: foe.x, y: foe.y, size: boss ? 1.1 : 0.45, t: 0 })
    this.shake = boss ? 0.7 : 0.25
    await this.leap(this.hero, foe.x, foe.y, 0.28, 1.1)
    this.k++
    if (this.k >= ENEMIES) return this.aim()
    if (boss) await this.enterStation()
    this.aim()
  }

  /** Walk on to the next station while its colours fade in. */
  private async enterStation() {
    const from = this.palette
    const to = worldOf(this.leagueIndex, stationOf(this.k))
    void this.tween(0.9, (t) => (this.palette = from.map((c, i) => mix(c, to[i], t))))
    for (let row = this.hero.y + 1; row <= waitRow(this.k); row++) {
      await this.leap(this.hero, waitFile(this.k), row, 0.14, 0.7)
      this.goal.y = row
    }
  }

  private async struck() {
    const foe = this.foes[min(this.k, ENEMIES - 1)]
    const { hero } = this
    const { x, y } = foe
    this.run = 0
    await this.leap(foe, hero.x, hero.y + 0.05, 0.26, 2)
    this.shake = 0.5
    this.sparks(hero.x, hero.y, 0.3, 14, RED)
    hero.sy = 0.2
    hero.sx = 1.7
    await this.leap(foe, x, y, 0.28, 1.4)
    await this.tween(0.25, (t) => {
      hero.sy = lerp(0.2, 1, t)
      hero.sx = lerp(1.7, 1, t)
    })
  }

  private async transform() {
    const { hero } = this
    this.ray([hero.x, hero.y, 18], [hero.x, hero.y, 0], 2, 1.4)
    await this.tween(0.7, (t) => {
      hero.z = 2 * t
      hero.turn = this.calm ? 0 : t * t * 4 * PI
    })
    hero.image = `w${this.league.becomes}`
    hero.turn = 0
    await this.tween(0.3, (t) => {
      hero.z = 2 * (1 - t * t)
      hero.size = lerp(1.45, 2.6, t)
    })
    this.waves.push({ x: hero.x, y: hero.y, size: 1.2, t: 0 })
    this.sparks(hero.x, hero.y, 1.5, 70, this.palette[5])
  }

  // --- attacks, one per kind of station; each ends in a single hit ---

  private async attack(id: Exclude<AttackId, 'any'>, foe: Figure) {
    const { hero } = this
    const mid = foe.size / 2
    switch (id) {
      case 'slam': {
        const queen = this.helper('wQ', foe.x, foe.y - 0.05, 9, max(1.9, foe.size))
        await this.tween(0.24, (t) => (queen.z = lerp(9, mid, t * t)))
        return this.leave(queen)
      }
      case 'fork': {
        const knight = this.helper('wN', hero.x, hero.y, 0.5, 1.7)
        await this.leap(knight, foe.x, foe.y - 0.1, 0.28, 2.4, mid)
        for (const side of [-1, 1]) {
          this.ray([foe.x + side * 3.5, foe.y + 2, 6], [foe.x, foe.y, mid], 0.8, 0.28, 0.3)
          this.ray([foe.x, foe.y, mid], [foe.x + side * 3, foe.y + 1, 0], 0.6, 0.28, 0.3)
        }
        return this.leave(knight)
      }
      case 'crush': {
        const rooks = [-1, 1].map((side) => this.helper('wR', foe.x + side * 8, foe.y, 0.2, 1.9))
        await this.tween(0.26, (t) =>
          rooks.forEach((r, i) => (r.x = foe.x + (i ? 1 : -1) * lerp(8, foe.size * 0.34, t * t))),
        )
        return rooks.forEach((r) => this.leave(r))
      }
      case 'spear': {
        const bishop = this.helper('wB', hero.x, hero.y - 4, 1, 1.7)
        this.ray([hero.x, hero.y - 4, 1], [foe.x, foe.y + 20, 1], 0.5, 0.45)
        await this.tween(0.22, (t) => {
          bishop.x = lerp(hero.x, foe.x, t)
          bishop.y = lerp(hero.y - 4, foe.y, t * t)
        })
        return this.leave(bishop)
      }
      case 'reveal': {
        const rook = this.helper('wR', hero.x, hero.y - 1.4, 0, 1.7)
        const knight = this.helper('wN', hero.x, hero.y + 0.8, 0, 1.6)
        await this.leap(knight, hero.x + (hero.x > 0 ? -2 : 2), hero.y + 1, 0.22, 1.5)
        this.ray([rook.x, rook.y, 1], [foe.x, foe.y, mid], 1.6, 0.35)
        this.leave(knight)
        return this.leave(rook)
      }
      case 'pin': {
        for (let i = 0; i < 4; i++) {
          const a = (i * PI) / 2 + 0.8
          const ground: Point = [foe.x + cos(a) * 3, foe.y + sin(a) * 3, 0]
          this.ray(ground, [foe.x, foe.y, mid], 0.5, 0.45, 0.25)
        }
        const bishop = this.helper('wB', foe.x, foe.y - 0.05, 8, max(1.7, foe.size * 0.9))
        await this.tween(0.26, (t) => (bishop.z = lerp(8, mid, t * t)))
        return this.leave(bishop)
      }
    }
  }

  private helper(image: PieceImage, x: number, y: number, z: number, size: number) {
    const h = { ...figure(image, x, y, size), z }
    this.helpers.push(h)
    return h
  }

  private leave(h: Figure) {
    void this.tween(0.3, (t) => {
      h.z += t * 0.4
      h.sx = h.sy = max(0.01, 1 - t)
    }).then(() => {
      this.helpers = this.helpers.filter((other) => other !== h)
    })
  }

  // --- effects ---

  private ray(a: Point, b: Point, width: number, life: number, jag = 0) {
    this.rays.push({ a, b, width, life, full: life, jag })
  }

  private sparks(x: number, y: number, z: number, count: number, color: Color) {
    for (let i = 0; i < count; i++) {
      const a = between(0, 2 * PI)
      const v = between(1, 5)
      this.particles.push({
        x,
        y,
        z,
        vx: cos(a) * v,
        vy: sin(a) * v,
        vz: between(2, 7),
        life: between(0.3, 0.8),
        size: between(0.05, 0.15),
        color,
      })
    }
  }

  private shatter(o: Figure, n: number) {
    const image = this.sprites.get(o.image)
    if (!image) return
    const cut = SPRITE / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const x = (i + 0.5) / n - 0.5
        const z = 1 - (j + 0.5) / n
        this.particles.push({
          x: o.x + x * o.size,
          y: o.y,
          z: z * o.size,
          vx: x * 10 + between(-1, 1),
          vy: between(0, 4),
          vz: z * 6 + between(0, 3),
          life: between(0.6, 1.2),
          size: o.size / n,
          color: BLACK,
          shard: { image, x: i * cut, y: j * cut, size: cut, turn: between(-10, 10) },
        })
      }
  }

  // --- time ---

  private tween(duration: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => this.tweens.push({ t: 0, duration, step, done }))
  }

  private async leap(o: Figure, x: number, y: number, duration: number, up: number, z = 0) {
    const from = { ...o }
    await this.tween(duration, (t) => {
      o.x = lerp(from.x, x, t)
      o.y = lerp(from.y, y, t)
      o.z = lerp(from.z, z, t) + 4 * up * t * (1 - t)
      o.sy = 1 + 0.2 * sin(t * PI)
      o.sx = 1 / o.sy
    })
    o.sx = o.sy = 1
  }

  private aim() {
    this.goal.x = this.hero.x * 0.65
    this.goal.y = this.hero.y
    this.goal.yaw = isBoss(this.k) ? (this.foes[this.k]?.x > 0 ? 0.16 : -0.16) : 0
  }

  private readonly frame = (time: number) => {
    this.request = requestAnimationFrame(this.frame)
    // Nothing going on (the player is thinking): 30 pictures a second are enough.
    const busy = this.tweens.length > 0 || this.particles.length > 0 || this.waiting > 0
    if (time - this.last < (busy ? 15 : 32)) return
    const raw = min(0.3, (time - this.last) / 1000)
    this.last = time
    const dt = raw * (1 + max(0, this.waiting - 1) * 1.5)
    this.now += raw
    for (const w of [...this.tweens]) {
      w.t += dt
      const t = min(1, w.t / w.duration)
      w.step(t)
      if (t === 1) {
        this.tweens = this.tweens.filter((other) => other !== w)
        w.done()
      }
    }
    for (const p of this.particles) {
      p.life -= dt
      p.vz -= 14 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
    }
    this.particles = this.particles.filter((p) => p.life > 0)
    for (const w of this.waves) w.t += dt
    this.waves = this.waves.filter((w) => w.t < 1.2)
    for (const r of this.rays) r.life -= dt
    this.rays = this.rays.filter((r) => r.life > 0)
    this.shake *= exp(-raw * 8)
    const follow = 1 - exp(-raw * 6)
    this.cam.x += (this.goal.x - this.cam.x) * follow
    this.cam.y += (this.goal.y - this.cam.y) * follow
    this.cam.yaw += (this.goal.yaw - this.cam.yaw) * follow
    this.draw()
  }

  // --- drawing (x right, y ahead, z up; one unit = one square) ---

  private async load() {
    const images: PieceImage[] = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK']
    images.push('bP', 'bN', 'bB', 'bR', 'bQ', 'bK')
    await Promise.all(
      images.map(async (id) => {
        const image = new Image()
        image.src = pieceUrl(id)
        await image.decode()
        const sprite = document.createElement('canvas')
        sprite.width = sprite.height = SPRITE
        sprite.getContext('2d')!.drawImage(image, 0, 0, SPRITE, SPRITE)
        this.sprites.set(id, sprite)
      }),
    )
  }

  private resize() {
    const scale = min(1.5, devicePixelRatio)
    this.width = max(1, this.canvas.clientWidth)
    this.height = max(1, this.canvas.clientHeight)
    this.canvas.width = this.width * scale
    this.canvas.height = this.height * scale
    this.g.setTransform(scale, 0, 0, scale, 0, 0)
    this.focal = min(this.height * 1.1, this.width * 1.5)
  }

  private static readonly PITCH = 0.27
  private static readonly DISTANCE = 5.4
  private static readonly EYE_HEIGHT = 3.3

  /** Screen position and size of one unit there; null behind the camera. */
  private project(x: number, y: number, z: number): readonly [number, number, number] | null {
    const { eye, focal } = this
    const dx = x - eye.x
    const dy = y - eye.y
    const dz = z - March.EYE_HEIGHT
    const across = dx * eye.cos - dy * eye.sin
    const ahead = dx * eye.sin + dy * eye.cos
    const cp = cos(March.PITCH)
    const sp = sin(March.PITCH)
    const depth = ahead * cp - dz * sp
    if (depth < 0.35) return null
    const s = focal / depth
    return [this.width / 2 + across * s, this.height / 2 - (ahead * sp + dz * cp) * s, s]
  }

  private draw() {
    const { g, width, height, palette, cam, calm } = this
    const [sky, horizon, voidColor, light, dark, accent] = palette
    this.eye = {
      x: cam.x - sin(cam.yaw) * March.DISTANCE,
      y: cam.y - cos(cam.yaw) * March.DISTANCE,
      cos: cos(cam.yaw),
      sin: sin(cam.yaw),
    }
    const line = height / 2 - this.focal * Math.tan(March.PITCH)
    g.save()
    if (!calm) g.translate(between(-1, 1) * this.shake * 10, between(-1, 1) * this.shake * 10)
    const back = g.createLinearGradient(0, line - height * 0.5, 0, line + height * 0.7)
    back.addColorStop(0, css(sky))
    back.addColorStop(0.42, css(horizon))
    back.addColorStop(0.47, css(mix(horizon, sky, 0.45)))
    back.addColorStop(0.8, css(voidColor))
    g.fillStyle = back
    g.fillRect(-20, -20, width + 40, height + 40)

    // The black king waits at the horizon and grows with every enemy beaten.
    const king = this.sprites.get('bK')
    if (king && this.k < ENEMIES - 10) {
      const w = height * lerp(0.28, 0.5, this.k / ENEMIES)
      const x = width / 2 - cam.yaw * this.focal
      g.drawImage(king, x - w / 2, line + height * 0.04 - w * 0.93, w, w)
      const fog = g.createLinearGradient(0, line - w * 0.45, 0, line + height * 0.05)
      fog.addColorStop(0, css(horizon, 0))
      fog.addColorStop(0.9, css(horizon, 0.95))
      fog.addColorStop(1, css(horizon, 0))
      g.fillStyle = fog
      g.fillRect(-20, line - w * 0.45, width + 40, w * 0.45 + height * 0.05)
    }

    const first = floor(cam.y) - 5
    for (let y = first + 30; y >= first; y--) {
      const far = max(0, min(1, (y - cam.y - 11) / 16))
      for (let x = -3; x <= 3; x++) {
        const onPath = PATH.has(`${x},${y}`)
        const z = this.squareHeight(x, y, onPath)
        if (z < -20) continue
        const a = this.project(x - 0.47, y - 0.47, z)
        const b = this.project(x + 0.47, y - 0.47, z)
        const c = this.project(x + 0.47, y + 0.47, z)
        const d = this.project(x - 0.47, y + 0.47, z)
        if (!a || !b || !c || !d) continue
        let color = (x + y) & 1 ? light : dark
        if (onPath) color = mix(color, accent, y <= this.hero.y + 0.3 ? 0.9 : 0.3)
        const e = this.project(x - 0.47, y - 0.47, z - 0.3)
        const f = this.project(x + 0.47, y - 0.47, z - 0.3)
        if (e && f) this.quad(a, b, f, e, css(mix(mix(color, BLACK, 0.55), horizon, far)))
        this.quad(a, b, c, d, css(mix(color, horizon, far * 0.85)))
      }
    }

    const near = this.foes.filter((f) => !f.dead && f.y < cam.y + 27 && f.y > cam.y - 5)
    const figures = [...near, this.hero, ...this.helpers].sort((a, b) => b.y - a.y)
    for (const o of figures) this.figure(o)
    this.drawParticles()
    for (const r of this.rays) this.drawRay(r, accent)
    g.restore()
  }

  /** Squares ahead are still flying into place, those behind fall away. */
  private squareHeight(x: number, y: number, onPath: boolean): number {
    let z = 0
    if (!this.calm) {
      const noise = sin(x * 127.1 + y * 311.7) * 43758.5
      const chance = noise - floor(noise)
      const ahead = y - this.cam.y
      if (ahead > 9 && !onPath) z += (chance - 0.45) * min(1, (ahead - 9) / 9) * 4
      const behind = -ahead - 1.5 - chance * 1.3
      if (behind > 0) z -= behind * behind * 1.6
    }
    for (const w of this.waves) {
      const r = hypot(x - w.x, y - w.y) - w.t * 11
      z += w.size * exp(-r * r) * max(0, 1 - w.t / 1.2)
    }
    return z
  }

  private quad(
    a: readonly number[],
    b: readonly number[],
    c: readonly number[],
    d: readonly number[],
    color: string,
  ) {
    const { g } = this
    g.fillStyle = color
    g.beginPath()
    g.moveTo(a[0], a[1])
    g.lineTo(b[0], b[1])
    g.lineTo(c[0], c[1])
    g.lineTo(d[0], d[1])
    g.closePath()
    g.fill()
  }

  private figure(o: Figure) {
    const { g } = this
    const sprite = this.sprites.get(o.image)
    const at = this.project(o.x, o.y, o.z)
    const ground = this.project(o.x, o.y, 0.02)
    if (!sprite || !at) return
    const w = at[2] * o.size
    if (ground) {
      g.fillStyle = `rgba(0,0,0,${0.45 / (1 + o.z * 0.5)})`
      g.beginPath()
      g.ellipse(ground[0], ground[1], w * 0.36 * o.sx, w * 0.13, 0, 0, 2 * PI)
      g.fill()
    }
    g.save()
    g.translate(at[0], at[1])
    if (o === this.hero && this.run >= 3) {
      // A run of clean puzzles makes the player's piece glow.
      const r = w * (0.65 + min(this.run, 10) * 0.03)
      const glow = g.createRadialGradient(0, -w * 0.45, w * 0.1, 0, -w * 0.45, r)
      glow.addColorStop(0, css(this.palette[5], 0.75))
      glow.addColorStop(1, css(this.palette[5], 0))
      g.fillStyle = glow
      g.fillRect(-r, -w * 0.45 - r, 2 * r, 2 * r)
    }
    if (o.turn) {
      g.translate(0, -w * 0.45)
      g.rotate(o.turn)
      g.translate(0, w * 0.45)
    } else if (o.k !== undefined && !this.calm) {
      g.rotate(sin(this.now * 2.2 + o.k) * 0.05)
    }
    g.scale(o.sx, o.sy)
    if (o.k !== undefined) g.globalAlpha = max(0.3, min(1, (27 - o.y + this.cam.y) / 10))
    g.drawImage(sprite, -w / 2, -w * 0.93, w, w)
    g.restore()
  }

  private drawParticles() {
    const { g } = this
    for (const p of this.particles) {
      const at = this.project(p.x, p.y, p.z)
      if (!at) continue
      const w = p.size * at[2]
      g.globalAlpha = min(1, p.life * 2.5)
      if (p.shard) {
        const { image, x, y, size, turn } = p.shard
        g.save()
        g.translate(at[0], at[1])
        g.rotate(turn * p.life)
        g.drawImage(image, x, y, size, size, -w / 2, -w / 2, w, w)
        g.restore()
      } else {
        g.fillStyle = css(p.color)
        g.beginPath()
        g.arc(at[0], at[1], w / 2, 0, 2 * PI)
        g.fill()
      }
    }
    g.globalAlpha = 1
  }

  private drawRay(r: March['rays'][number], accent: Color) {
    const { g } = this
    const steps = 9
    const points: (readonly [number, number, number])[] = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const off = r.jag && i > 0 && i < steps ? r.jag : 0
      const at = this.project(
        lerp(r.a[0], r.b[0], t) + between(-off, off),
        lerp(r.a[1], r.b[1], t),
        lerp(r.a[2], r.b[2], t) + between(-off, off),
      )
      if (at) points.push(at)
    }
    if (points.length < 2) return
    const fade = r.life / r.full
    const unit = min(160, points[points.length >> 1][2]) * r.width * 0.16
    g.lineCap = g.lineJoin = 'round'
    for (const [thick, color, alpha] of [
      [2.4, accent, 0.35],
      [0.8, WHITE, 1],
    ] as const) {
      g.strokeStyle = css(color, alpha * fade)
      g.lineWidth = max(1, unit * thick)
      g.beginPath()
      points.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
      g.stroke()
    }
  }
}

function figure(image: PieceImage, x: number, y: number, size: number): Figure {
  return { image, x, y, z: 0, size, sx: 1, sy: 1, turn: 0 }
}
