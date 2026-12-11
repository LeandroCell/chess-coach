import { Chess, type Move, type Square } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { MoveNav } from '../board/MoveList.tsx'
import { SpeakButton } from '../explain/SpeakButton.tsx'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { explainOpeningMove } from './openingMoves.ts'
import { useTheoryLine } from './useTheoryLine.ts'

const STEP_MS = 2600

/**
 * Plays an opening line move by move on a small board, each move explained.
 * Book moves first, then Stockfish's continuation (marked), up to ten moves each.
 */
export function OpeningPlayer({ line, title }: { line: readonly string[]; title: string }) {
  const { settings } = useSettings()
  const plies = useTheoryLine(line)
  const [ply, setPly] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')

  // Positions and moves along the line, computed once per line.
  const steps = useMemo(() => {
    const chess = new Chess()
    const out: { fen: string; move: Move; text: string }[] = []
    for (const { san } of plies) {
      const before = chess.fen()
      const previous = out.at(-1)?.move
      const move = chess.move(san)
      out.push({ fen: chess.fen(), move, text: explainOpeningMove(before, san, previous) })
    }
    return out
  }, [plies])

  const shown = Math.min(ply, steps.length)
  // Playing stops by itself at the end of the line.
  const running = playing && shown < steps.length
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setPly(shown + 1), shown === 0 ? 400 : STEP_MS)
    return () => clearTimeout(timer)
  }, [running, shown])

  const current = shown > 0 ? steps[shown - 1] : null
  const fen = current?.fen ?? new Chess().fen()
  const lastMove = current ? ([current.move.from, current.move.to] as [Square, Square]) : undefined
  const bookPlies = plies.filter((p) => p.book).length

  return (
    <div className="opening-player">
      <div className="opening-player-board">
        <ChessBoard
          fen={fen}
          orientation={orientation}
          turnColor={shown % 2 === 0 ? 'white' : 'black'}
          lastMove={lastMove}
        />
      </div>
      <div className="opening-player-side">
        <div className="opening-player-head">
          <strong>{title}</strong>
          <button
            className="opening-play"
            onClick={() => {
              if (!running && shown >= steps.length) setPly(0)
              setPlaying(!running)
            }}
          >
            {running ? '⏸ Pause' : shown >= steps.length && shown > 0 ? '↺ Nochmal' : '▶ Abspielen'}
          </button>
        </div>
        <ol className="opening-player-moves">
          {plies.map((p, i) => (
            <li key={i} className={p.book ? undefined : 'engine-ply'}>
              {i % 2 === 0 && <span className="theory-num">{i / 2 + 1}.</span>}
              <button
                className={i + 1 === shown ? 'move move-current' : 'move'}
                onClick={() => {
                  setPlaying(false)
                  setPly(i + 1)
                }}
              >
                {formatSan(p.san, settings.notation)}
              </button>
            </li>
          ))}
        </ol>
        {bookPlies < plies.length && (
          <p className="opening-player-legend">
            <span className="legend-book">Theorie</span> ·{' '}
            <span className="legend-engine">Fortsetzung von Stockfish</span>
          </p>
        )}
        <p className="opening-player-text" aria-live="polite">
          {current ? (
            <>
              <strong>
                {Math.ceil(shown / 2)}
                {shown % 2 === 1 ? '.' : '…'} {formatSan(current.move.san, settings.notation)}
              </strong>{' '}
              {current.text}
              {shown > bookPlies && (
                <em className="engine-note"> (Stockfish, keine Buchtheorie)</em>
              )}
              <SpeakButton text={`${current.move.san}. ${current.text}`} />
            </>
          ) : (
            'Drück auf Abspielen oder nimm die Pfeiltasten: jeder Zug wird erklärt.'
          )}
        </p>
        <MoveNav
          ply={shown}
          last={steps.length}
          onSelect={(target) => {
            setPlaying(false)
            setPly(target)
          }}
          onFlip={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
        />
      </div>
    </div>
  )
}
