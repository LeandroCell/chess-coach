import { LINES } from '../board/openings.ts'
import { THEORY } from './openingTheory.ts'

/** One trainable line: a family, maybe a variation, and its moves in SAN. */
export interface CatalogLine {
  id: string
  family: string
  variation: string | null
  line: string[]
}

const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase())

/**
 * Every opening line we know: the named lines of the free board (openings.ts,
 * "Family: Variation") and the hand-written theory with its variations. The
 * trainer continues each with Stockfish up to ten moves.
 */
export function openingCatalog(): CatalogLine[] {
  const byId = new Map<string, CatalogLine>()
  const add = (family: string, variation: string | null, line: string[]) => {
    const id = variation ? `${family}: ${variation}` : family
    const known = byId.get(id)
    if (!known || known.line.length < line.length) byId.set(id, { id, family, variation, line })
  }
  for (const [name, ...lines] of LINES) {
    const [family, variation] = name.split(': ')
    const longest = lines.reduce((a, b) => (b.length > a.length ? b : a))
    add(family, variation ?? null, longest)
  }
  for (const [family, t] of Object.entries(THEORY)) {
    add(family, null, t.line)
    for (const v of t.variations ?? []) if (v.line) add(family, title(v.match), v.line)
  }
  return [...byId.values()].sort(
    (a, b) =>
      a.family.localeCompare(b.family) ||
      (a.variation ?? '').localeCompare(b.variation ?? '', 'de'),
  )
}

/** Catalog grouped by family, families sorted by name. */
export function catalogFamilies(): { family: string; lines: CatalogLine[] }[] {
  const groups = new Map<string, CatalogLine[]>()
  for (const line of openingCatalog())
    groups.set(line.family, [...(groups.get(line.family) ?? []), line])
  return [...groups].map(([family, lines]) => ({ family, lines }))
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Best catalog entry for a row of the opening table (Chess.com names). */
export function catalogFor(family: string, variation: string | null): CatalogLine | null {
  const all = openingCatalog()
  const fam = all.filter((c) => norm(c.family) === norm(family))
  if (variation) {
    const v = norm(variation)
    const hit = fam.find(
      (c) => c.variation && (v.includes(norm(c.variation)) || norm(c.variation).includes(v)),
    )
    if (hit) return hit
  }
  return fam.find((c) => c.variation === null) ?? fam[0] ?? null
}
