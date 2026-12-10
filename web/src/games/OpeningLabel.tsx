import './opening.css'
import { openingDetail } from './openingName.ts'

/** Opening family, then the variation and the moves that name it, e.g. "Scotch Game 3…d6". */
export function OpeningLabel({ name }: { name: string | null | undefined }) {
  const { family, variation, moves } = openingDetail(name)
  return (
    <span className="opening-label" title={name ?? undefined}>
      <span className="opening-family">{family}</span>
      {variation && <span className="opening-variation">{variation}</span>}
      {moves && <span className="opening-moves">{moves}</span>}
    </span>
  )
}
