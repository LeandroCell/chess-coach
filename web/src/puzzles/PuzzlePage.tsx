import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Chess, Square } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { evaluatePosition } from '../analysis/evaluate.ts'
import { api, errorMessage } from '../api/client.ts'
import type { PuzzleRating } from '../api/schema.gen.ts'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { PromotionPicker } from '../board/PromotionPicker.tsx'
import { legalDests, needsPromotion, toSide } from '../board/game.ts'
import { WinCelebration } from '../board/WinCelebration.tsx'
import { useSettings } from '../settings/useSettings.ts'
import { appendRecord } from './puzzleLog.ts'
import {
  applyResult,
  chesscomEstimate,
  expectedMove,
  retry,
  playerMoved,
  positionAfter,
  solutionSan,
  startPuzzle,
  themeLabels,
  trainingFor,
  trainingOptions,
  type PuzzleStart,
  type TrainingOption,
  triggerPlayed,
  type PuzzleState,
} from './puzzle.ts'
import './puzzles.css'

/** Pause before the opponent's triggering move, so the player sees the start position. */
const TRIGGER_DELAY_MS = 700
/** Pause before the opponent's reply. */
const REPLY_DELAY_MS = 350
/** How long a wrong move stays on the board before it is taken back. */
const MISS_MS = 900

/** Hint stages: 1 = highlight the piece, 2 = show the move. */
type Hint = { stage: 0 } | { stage: 1 | 2; uci: string }

type Load =
  { kind: 'loading' } | { kind: 'empty'; message: string } | { kind: 'error'; message: string }

const toSquares = (uci: string): [Square, Square] => [
  uci.slice(0, 2) as Square,
  uci.slice(2, 4) as Square,
]

/** Puzzle trainer: Lichess puzzles near the own rating, or own mistakes as repetition. */
export function PuzzlePage({ start }: { start?: PuzzleStart | null } = {}) {
  const { settings } = useSettings()
  const options = trainingOptions(start)
  const [training, setTraining] = useState((start && trainingFor(start, options)) ?? options[0].id)
  const [state, setState] = useState<PuzzleState | null>(null)
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [rating, setRating] = useState<PuzzleRating | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ from: Square; to: Square } | null>(null)
  const [session, setSession] = useState({ solved: 0, helped: 0, streak: 0 })
  const [hint, setHint] = useState<Hint>({ stage: 0 })
  /** True once a hint was used or a move missed in this puzzle. */
  const [helped, setHelped] = useState(false)
  const [showSolution, setShowSolution] = useState(false)
  const [celebrated, setCelebrated] = useState<string | null>(null)
  const puzzleRef = useRef(0)
  /** The puzzle on the board, for the local statistics log (puzzleLog.ts). */
  const tracked = useRef<{
    puzzle: PuzzleState['puzzle']
    started: number
    misses: number
    hints: number
    ratingAfter: number | null
    logged: boolean
  } | null>(null)

  /** Writes the tracked puzzle to the log once: solved, or given up after trying. */
  const logPuzzle = useCallback((solved: boolean) => {
    const t = tracked.current
    if (!t || t.logged) return
    if (!solved && t.misses === 0 && t.hints === 0) return
    t.logged = true
    appendRecord({
      id: t.puzzle.id,
      at: new Date().toISOString(),
      source: t.puzzle.source,
      rating: t.puzzle.rating,
      themes: t.puzzle.themes,
      solved,
      clean: solved && t.misses === 0 && t.hints === 0,
      misses: t.misses,
      hints: t.hints,
      seconds: Math.round((Date.now() - t.started) / 1000),
      ratingAfter: t.ratingAfter,
    })
  }, [])

  const loadRating = useCallback(async () => {
    const { data } = await api.GET('/api/puzzles/rating')
    if (data) setRating(data)
  }, [])

  const next = useCallback(
    async (choice = training) => {
      logPuzzle(false)
      tracked.current = null
      const id = ++puzzleRef.current
      const option = options.find((t) => t.id === choice) ?? options[0]
      setState(null)
      setError(null)
      setShowSolution(false)
      setHint({ stage: 0 })
      setHelped(false)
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
        tracked.current = {
          puzzle: data,
          started: Date.now(),
          misses: 0,
          hints: 0,
          ratingAfter: null,
          logged: false,
        }
        setTimeout(() => {
          if (id === puzzleRef.current) setState((s) => s && triggerPlayed(s))
        }, TRIGGER_DELAY_MS)
      } catch {
        if (id === puzzleRef.current)
          setLoad({ kind: 'error', message: 'Backend nicht erreichbar.' })
      }
    },
    // options only change with `start`, which keys this page
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [training],
  )

  useEffect(() => {
    // Deferred so the first load does not set state inside the effect itself.
    const timer = setTimeout(() => {
      void loadRating()
      void next()
    }, 0)
    return () => {
      clearTimeout(timer)
      // Leaving the page after trying counts as given up.
      logPuzzle(false)
    }
    // Only on first open; later puzzles come from the buttons.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!state) {
    return (
      <section className="puzzles">
        <PuzzleHeader
          rating={rating}
          options={options}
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
  const done = phase === 'solved'

  async function commit(from: Square, to: Square, promotion?: string) {
    if (!state || state.phase !== 'solving') return
    const uci = `${from}${to}${promotion ?? ''}`
    const id = puzzleRef.current
    const moved = playerMoved(state, uci)
    setState(moved)
    setHint({ stage: 0 })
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
      if (tracked.current && data.ratingUpdate)
        tracked.current.ratingAfter = data.ratingUpdate.after
      if (data.status === 'continue') {
        setTimeout(() => {
          if (id === puzzleRef.current) setState(applyResult(moved, data))
        }, REPLY_DELAY_MS)
        return
      }
      const after = applyResult(moved, data)
      setState(after)
      if (data.status === 'failed') {
        // Show the wrong move briefly, then take it back for another try.
        setHelped(true)
        if (tracked.current) tracked.current.misses++
        setTimeout(() => {
          if (id === puzzleRef.current) setState((s) => s && retry(s))
        }, MISS_MS)
        if (state.misses === 0) void loadRating()
        return
      }
      const clean = !helped
      logPuzzle(true)
      setSession((s) =>
        clean
          ? { solved: s.solved + 1, helped: s.helped, streak: s.streak + 1 }
          : { solved: s.solved, helped: s.helped + 1, streak: 0 },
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

  async function askHint() {
    if (!state || state.phase !== 'solving') return
    setHelped(true)
    if (tracked.current) tracked.current.hints++
    if (hint.stage === 1) return setHint({ stage: 2, uci: hint.uci })
    // The solution once the backend sent it, else the engine's best move.
    let uci = expectedMove(state)
    if (!uci) {
      try {
        uci = (await evaluatePosition(chess.fen())).bestMove?.uci ?? null
      } catch {
        setError('Für einen Hinweis braucht das Backend Stockfish.')
        return
      }
    }
    if (uci) setHint({ stage: 1, uci })
  }

  // Wrong move: red arrow. Hint: circle on the piece, then the move as an arrow.
  const shapes: DrawShape[] = []
  if (phase === 'missed') {
    const [pf, pt] = toSquares(state.playerMoves.at(-1)!)
    shapes.push({ orig: pf, dest: pt, brush: 'red' })
  } else if (hint.stage > 0 && 'uci' in hint) {
    const [hf, ht] = toSquares(hint.uci)
    shapes.push(
      hint.stage === 1 ? { orig: hf, brush: 'green' } : { orig: hf, dest: ht, brush: 'green' },
    )
  }
  const boardFen = chess.fen()
  const solution =
    done && state.solution ? solutionSan(puzzle.fen, puzzle.opponentMove, state.solution) : []
  const change = state.ratingChange
    ? Math.round(state.ratingChange.after - state.ratingChange.before)
    : null

  return (
    <section className="puzzles">
      <PuzzleHeader
        rating={rating}
        options={options}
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
            lastMove={lastUci ? toSquares(lastUci) : undefined}
            inCheck={chess.inCheck()}
            onMove={handleMove}
            shapes={shapes}
          />
          {pending && (
            <PromotionPicker
              square={pending.to}
              color={puzzle.playerColor}
              orientation={puzzle.playerColor}
              onPick={(piece) => {
                setPending(null)
                void commit(pending.from, pending.to, piece)
              }}
              onCancel={() => setPending(null)}
            />
          )}
          {phase === 'solved' && !helped && settings.winCelebration && celebrated !== puzzle.id && (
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
                <span>
                  {hint.stage === 1
                    ? 'Mit der markierten Figur geht es weiter.'
                    : hint.stage === 2
                      ? 'Der grüne Pfeil zeigt den Zug.'
                      : state.misses > 0
                        ? `Neuer Versuch (${state.misses}× daneben). Du hast unbegrenzt Versuche.`
                        : 'Finde den besten Zug.'}
                </span>
              </>
            )}
            {phase === 'missed' && (
              <>
                <strong>Das war es nicht.</strong>
                <span>Der Zug wird zurückgenommen, versuch es nochmal.</span>
              </>
            )}
            {phase === 'solved' && (
              <>
                <strong>{helped ? 'Geschafft!' : 'Gelöst!'}</strong>
                <span>
                  {helped ? 'Mit Hinweis oder nach Fehlversuch. ' : ''}
                  {change !== null ? `Puzzle-Rating ${signed(change)}` : ''}
                </span>
              </>
            )}
          </div>

          {error && <p className="stats-error">{error}</p>}

          <dl className="puzzle-facts">
            {/* Only Chess.com numbers on the site; the Lichess value is converted. */}
            <div title="Auf die Chess.com-Skala umgerechnet (Faustregel)">
              <dt>Schwierigkeit</dt>
              <dd>
                ca. {chesscomEstimate(puzzle.rating)}
                <span className="puzzle-sub"> Chess.com</span>
              </dd>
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

          {!done && (
            <button
              className="puzzle-hint"
              onClick={() => void askHint()}
              disabled={phase !== 'solving' || hint.stage === 2}
            >
              💡 {hint.stage === 0 ? 'Hinweis' : 'Zug zeigen'}
            </button>
          )}

          <div className="puzzle-session">
            <span>
              <strong className="good">{session.solved}</strong> gelöst
            </span>
            <span>
              <strong>{session.helped}</strong> mit Hilfe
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
  options,
  training,
  onTraining,
}: {
  rating: PuzzleRating | null
  options: readonly TrainingOption[]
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
        {options.map((t) => (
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
