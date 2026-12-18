import { useEffect } from 'react'
import { LEAGUES, STATIONS_PER_LEAGUE } from './leagues.ts'
import { play } from './march/sound.ts'
import { pieceUrl } from './pieceArt.ts'

interface Props {
  /** The league just finished. */
  league: number
  stars: number
  onDone: () => void
}

/** The whole league is beaten: the player's piece turns into the next one. */
export function Ascension({ league, stars, onDone }: Props) {
  const { name, piece, becomes, shout } = LEAGUES[league]
  const next = LEAGUES[league + 1]
  useEffect(() => play('ascend'), [])
  return (
    <div
      className="league-ascension"
      data-league={(next ?? LEAGUES[league]).id}
      role="dialog"
      aria-modal
      aria-label={`${name} geschafft`}
    >
      <div className="league-rays" aria-hidden />
      <div className="league-metamorph" aria-hidden>
        <img alt="" src={pieceUrl(`w${piece}`)} />
        <img alt="" src={pieceUrl(`w${becomes}`)} />
      </div>
      <h2>{shout}</h2>
      <p>
        {name} geschafft, mit {stars} von {3 * STATIONS_PER_LEAGUE} Sternen
      </p>
      <button className="league-play" onClick={onDone} autoFocus>
        {next ? `Auf in die ${next.name}` : 'Zur Übersicht'}
      </button>
    </div>
  )
}
