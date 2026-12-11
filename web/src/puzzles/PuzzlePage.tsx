import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Chess, Square } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { PuzzleRating } from '../api/schema.gen.ts'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { legalDests, needsPromotion, toSide } from '../board/game.ts'
import { WinCelebration } from '../board/WinCelebration.tsx'
import { useSettings } from '../settings/useSettings.ts'
import {
  applyResult,
  playerMoved,
  positionAfter,
  solutionSan,
  startPuzzle,
  themeLabels,
  TRAINING,
  triggerPlayed,
  type PuzzleState,
} from './puzzle.ts'
import './puzzles.css'

/** Pause before the opponent's triggering move, so the player sees the start position. */
const TRIGGER_DELAY_MS = 700
/** Pause before the opponent's reply. */
const REPLY_DELAY_MS = 350

type Load =
  { kind: 'loading' } | { kind: 'empty'; message: string } | { kind: 'error'; message: string }

const toSquares = (uci: string): [Square, Square] => [
  uci.slice(0, 2) as Square,
  uci.slice(2, 4) as Square,
]

/** Puzzle trainer: Lichess puzzles near the own rating, or own mistakes as repetition. */
export function PuzzlePage() {
  const { settings } = useSettings()
  const [training, setTraining] = useState(TRAINING[0].id)
  const [state, setState] = useState<PuzzleState | null>(null)
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [rating, setRating] = useState<PuzzleRating | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ from: Square; to: Square } | null>(null)
  const [session, setSession] = useState({ solved: 0, failed: 0, streak: 0 })
  const [showSolution, setShowSolution] = useState(false)
  const [celebrated, setCelebrated] = useState<string | null>(null)
  const puzzleRef = useRef(0)

  const loadRating = useCallback(async () => {
    const { data } = await api.GET('/api/puzzles/rating')
    if (data) setRating(data)
  }, [])

  const next = useCallback(
    async (choice = training) => {
      const id = ++puzzleRef.current
      const option = TRAINING.find((t) => t.id === choice) ?? TRAINING[0]
      setState(null)
      setError(null)
      setShowSolution(false)
      setLoad({ kind: 'loading' })
      try {
        const { data, error, response } = await api.GET('/api/puzzles/next', {
          params: { query: { source: option.source, theme: option.theme } },
        })
        if (id !== puzzleRef.current) return
        if (!data) {
          setLoad(
            response.status === 404
              ? {
                  kind: 'empty',
                  message:
                    option.source === 'own-game'
                      ? 'Gerade ist keine eigene Stellung zur Wiederholung fällig. Schau später wieder rein.'
                      : 'Zu diesem Thema gibt es gerade kein passendes Puzzle.',
                }
              : { kind: 'error', message: errorMessage(error) },
          )
          return
        }
        setState(startPuzzle(data))
        setTimeout(() => {
          if (id === puzzleRef.current) setState((s) => s && triggerPlayed(s))
        }, TRIGGER_DELAY_MS)
      } catch {
        if (id === puzzleRef.current)
          setLoad({ kind: 'error', message: 'Backend nicht erreichbar.' })
      }
    },
    [training],
  )

  useEffect(() => {
    // Deferred so the first load does not set state inside the effect itself.
    const timer = setTimeout(() => {
      void loadRating()
      void next()
    }, 0)
    return () => clearTimeout(timer)
    // Only on first open; later puzzles come from the buttons.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!state) {
    return (
      <section className="puzzles">
        <PuzzleHeader
          rating={rating}
          training={training}
          onTraining={(t) => {
            setTraining(t)
            void next(t)
          }}
        />
        <p className={load.kind === 'error' ? 'stats-error' : 'hint'}>
          {load.kind === 'loading' ? 'Puzzle wird geladen …' : load.message}
        </p>
        {load.kind !== 'loading' && (
          <button className="puzzle-next" onClick={() => void next()}>
            Nochmal versuchen
          </button>
        )}
      </section>
    )
  }

  const { puzzle, phase } = state
  let chess: Chess
  try {
    chess = positionAfter(puzzle.fen, state.line)
  } catch {
    chess = positionAfter(puzzle.fen, state.line.slice(0, -1))
  }
  const turn = toSide(chess.turn())
  const myTurn = phase === 'solving' && turn === puzzle.playerColor
  const lastUci = state.line.at(-1)
  const done = phase === 'solved' || phase === 'failed'

  async function commit(from: Square, to: Square, promotion?: string) {
    if (!state || state.phase !== 'solving') return
    const uci = `${from}${to}${promotion ?? ''}`
    const id = puzzleRef.current
    const moved = playerMoved(state, uci)
    setState(moved)
    try {
      const { data, error } = await api.POST('/api/puzzles/{puzzleId}/attempt', {
        params: { path: { puzzleId: state.puzzle.id } },
        body: { moves: moved.playerMoves },
      })
      if (id !== puzzleRef.current) return
      if (!data) {
        setError(errorMessage(error))
        setState(state)
        return
      }
      if (data.status === 'continue') {
        setTimeout(() => {
          if (id === puzzleRef.current) setState(applyResult(moved, data))
        }, REPLY_DELAY_MS)
        return
      }
      setState(applyResult(moved, data))
      setSession((s) =>
        data.status === 'solved'
          ? { solved: s.solved + 1, failed: s.failed, streak: s.streak + 1 }
          : { solved: s.solved, failed: s.failed + 1, streak: 0 },
      )
      void loadRating()
    } catch {
      if (id === puzzleRef.current) {
        setError('Backend nicht erreichbar.')
        setState(state)
      }
    }
  }

  function handleMove(from: Square, to: Square) {
    if (needsPromotion(chess, from, to)) setPending({ from, to })
    else void commit(from, to)
  }

  // After a miss: red arrow for the played move, green for the right one.
  const shapes: DrawShape[] = []
  if (phase === 'failed' && state.solution) {
    const missIndex = (state.playerMoves.length - 1) * 2
    const right = state.solution[missIndex]
    const [pf, pt] = toSquares(state.playerMoves.at(-1)!)
    shapes.push({ orig: pf, dest: pt, brush: 'red' })
    if (right) {
      const [rf, rt] = toSquares(right)
      shapes.push({ orig: rf, dest: rt, brush: 'green' })
    }
  }
  const boardFen =
    phase === 'failed' ? positionAfter(puzzle.fen, state.line.slice(0, -1)).fen() : chess.fen()
  const solution =
    done && state.solution ? solutionSan(puzzle.fen, puzzle.opponentMove, state.solution) : []
  const change = state.ratingChange
    ? Math.round(state.ratingChange.after - state.ratingChange.before)
    : null

  return (
    <section className="puzzles">
      <PuzzleHeader
        rating={rating}
        training={training}
        onTraining={(t) => {
          setTraining(t)
          void next(t)
        }}
      />
      <div className="puzzle-layout">
        <div className="play-board puzzle-board">
          <ChessBoard
            key={`${puzzle.id}${pending ? '-promoting' : ''}`}
            fen={boardFen}
            orientation={puzzle.playerColor}
            turnColor={turn}
            // Never undefined while the puzzle runs: chessground binds input only
            // to boards that are created interactive.
            dests={done ? undefined : myTurn && !pending ? legalDests(chess) : new Map()}
            lastMove={phase === 'failed' || !lastUci ? undefined : toSquares(lastUci)}
            inCheck={phase !== 'failed' && chess.inCheck()}
            onMove={handleMove}
            shapes={shapes}
          />
          {phase === 'solved' && settings.winCelebration && celebrated !== puzzle.id && (
            <WinCelebration
              title="Gelöst!"
              subtitle={change !== null ? `${signed(change)} Punkte` : 'Stark gespielt'}
              onDone={() => setCelebrated(puzzle.id)}
            />
          )}
        </div>

        <aside className="puzzle-panel">
          <div className={`puzzle-status status-${phase}`}>
            {phase === 'intro' && <strong>Der Gegner zieht …</strong>}
            {(phase === 'solving' || phase === 'checking') && (
              <>
                <strong>{puzzle.playerColor === 'white' ? 'Weiß' : 'Schwarz'} am Zug</strong>
                <span>Finde den besten Zug.</span>
              </>
            )}
            {phase === 'solved' && (
              <>
                <strong>Gelöst!</strong>
                <span>
                  {change !== null ? `Puzzle-Rating ${signed(change)}` : 'Stark gespielt.'}
                </span>
              </>
            )}
            {phase === 'failed' && (
              <>
                <strong>Nicht ganz.</strong>
                <span>
                  Grün ist der richtige Zug
                  {change !== null ? ` · Puzzle-Rating ${signed(change)}` : ''}.
                </span>
              </>
            )}
          </div>

          {pending && (
            <div className="promotion">
              <span>Umwandeln in:</span>
              {(['q', 'r', 'b', 'n'] as const).map((piece) => (
                <button
                  key={piece}
                  onClick={() => {
                    setPending(null)
                    void commit(pending.from, pending.to, piece)
                  }}
                >
                  {{ q: '♕ Dame', r: '♖ Turm', b: '♗ Läufer', n: '♘ Springer' }[piece]}
                </button>
              ))}
            </div>
          )}

          {error && <p className="stats-error">{error}</p>}

          <dl className="puzzle-facts">
            <div>
              <dt>Schwierigkeit</dt>
              <dd>{puzzle.rating}</dd>
            </div>
            <div>
              <dt>Quelle</dt>
              <dd>{puzzle.source === 'own-game' ? 'Deine Partie' : 'Lichess'}</dd>
            </div>
          </dl>

          {done && (
            <div className="puzzle-themes">
              {themeLabels(puzzle.themes).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          )}

          {done && solution.length > 0 && (
            <div className="puzzle-solution">
              {showSolution ? (
                <p>
                  <span className="tile-label">Lösung </span>
                  {solution.join(' ')}
                </p>
              ) : (
                <button onClick={() => setShowSolution(true)}>Ganze Lösung zeigen</button>
              )}
            </div>
          )}

          {done && puzzle.gameUrl && (
            <a className="puzzle-link" href={puzzle.gameUrl} target="_blank" rel="noreferrer">
              Zur Partie
            </a>
          )}

          <div className="puzzle-session">
            <span>
              <strong className="good">{session.solved}</strong> gelöst
            </span>
            <span>
              <strong className="bad">{session.failed}</strong> verfehlt
            </span>
            <span>
              <strong>{session.streak}</strong> in Folge
            </span>
          </div>

          <button
            className="puzzle-next"
            onClick={() => void next()}
            disabled={phase === 'checking'}
          >
            {done ? 'Nächstes Puzzle' : 'Überspringen'}
          </button>
        </aside>
      </div>
    </section>
  )
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

function PuzzleHeader({
  rating,
  training,
  onTraining,
}: {
  rating: PuzzleRating | null
  training: string
  onTraining: (id: string) => void
}) {
  return (
    <header className="puzzle-header">
      <div className="puzzle-rating">
        <span className="tile-label">Puzzle-Rating</span>
        <strong>{rating ? Math.round(rating.rating) : '–'}</strong>
        {rating && (
          <span className="tile-label">
            ± {Math.round(rating.deviation)} · {rating.attempts} Versuche
          </span>
        )}
      </div>
      <div className="segmented puzzle-training" role="group" aria-label="Training">
        {TRAINING.map((t) => (
          <button
            key={t.id}
            className={t.id === training ? 'active' : undefined}
            aria-pressed={t.id === training}
            onClick={() => onTraining(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
    </header>
  )
}
