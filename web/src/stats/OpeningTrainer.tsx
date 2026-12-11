import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, type Square } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { evaluatePosition } from '../analysis/evaluate.ts'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { legalDests, type Side } from '../board/game.ts'
import { SpeakButton } from '../explain/SpeakButton.tsx'
import { evalWords } from '../explain/explain.ts'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { catalogFamilies, type CatalogLine } from './openingCatalog.ts'
import { explainOpeningMove, openingMoveIdea } from './openingMoves.ts'
import { judgeWrong, lineSteps, sameMove, sideAt } from './openingTrainer.ts'
import { useTheoryLine } from './useTheoryLine.ts'

/** Pause before the opponent's theory move. */
const REPLY_MS = 650

type Feedback =
  | { kind: 'start' }
  | { kind: 'right' | 'done'; text: string; engine: boolean }
  | { kind: 'wrong'; san: string; why: string | null; idea: string }

/**
 * Opening trainer: the player plays one side of a line, the board plays the other.
 * A wrong move is taken back; Stockfish says what it costs, and the idea of the
 * theory move is described without giving it away. Hint: piece, then arrow.
 */
export function OpeningTrainer({ initial }: { initial?: CatalogLine | null }) {
  const families = useMemo(() => catalogFamilies(), [])
  const [choice, setChoice] = useState<CatalogLine>(initial ?? families[0].lines[0])
  const [side, setSide] = useState<Side>('white')
  const [run, setRun] = useState(0)
  const family = families.find((f) => f.family === choice.family) ?? families[0]

  return (
    <div className="trainer">
      <div className="trainer-pick">
        <label>
          <span>Eröffnung</span>
          <select
            value={choice.family}
            onChange={(e) => {
              const f = families.find((x) => x.family === e.target.value)
              if (f) setChoice(f.lines[0])
            }}
          >
            {families.map((f) => (
              <option key={f.family} value={f.family}>
                {f.family}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Variante</span>
          <select
            value={choice.id}
            onChange={(e) => {
              const l = family.lines.find((x) => x.id === e.target.value)
              if (l) setChoice(l)
            }}
          >
            {family.lines.map((l) => (
              <option key={l.id} value={l.id}>
                {l.variation ?? 'Hauptlinie'}
              </option>
            ))}
          </select>
        </label>
        <div className="segmented" role="group" aria-label="Deine Farbe">
          {(['white', 'black'] as const).map((s) => (
            <button
              key={s}
              className={s === side ? 'active' : undefined}
              aria-pressed={s === side}
              onClick={() => setSide(s)}
            >
              {s === 'white' ? 'Als Weiß' : 'Als Schwarz'}
            </button>
          ))}
        </div>
      </div>
      <TrainerRun
        key={`${choice.id}|${side}|${run}`}
        book={choice.line}
        side={side}
        onRestart={() => setRun(run + 1)}
      />
    </div>
  )
}

function TrainerRun({
  book,
  side,
  onRestart,
}: {
  book: readonly string[]
  side: Side
  onRestart: () => void
}) {
  const { settings } = useSettings()
  const plies = useTheoryLine(book)
  const line = useMemo(() => plies.map((p) => p.san), [plies])
  const steps = useMemo(() => lineSteps(line), [line])
  const [ply, setPly] = useState(0)
  const [feedback, setFeedback] = useState<Feedback>({ kind: 'start' })
  const [hint, setHint] = useState(0)
  const [stats, setStats] = useState({ mistakes: 0, hints: 0 })
  const [resync, setResync] = useState(0)

  const finished = ply >= steps.length && steps.length > 0
  const playerTurn = !finished && sideAt(ply) === side
  const position = useMemo(() => {
    const chess = new Chess()
    for (const s of line.slice(0, ply)) chess.move(s)
    return chess
  }, [line, ply])
  const fen = position.fen()
  const last = ply > 0 ? steps[ply - 1].move : null
  const theory = ply < steps.length ? steps[ply] : null
  const isBook = ply < plies.length && plies[ply].book

  // The board plays the other side's theory move.
  useEffect(() => {
    if (finished || playerTurn || !theory) return
    const timer = setTimeout(() => setPly((p) => p + 1), ply === 0 ? 400 : REPLY_MS)
    return () => clearTimeout(timer)
  }, [finished, playerTurn, theory, ply])

  function onMove(from: Square, to: Square) {
    if (!theory) return
    const chess = new Chess(position.fen())
    const move = chess.move({ from, to, promotion: 'q' })
    if (sameMove(move.san, theory.move.san)) {
      setFeedback({
        kind: ply + 1 >= steps.length ? 'done' : 'right',
        text: explainOpeningMove(theory.fen, theory.move.san, last ?? undefined),
        engine: !isBook,
      })
      setHint(0)
      setPly(ply + 1)
      return
    }
    // Wrong: take it back, explain with Stockfish.
    setStats((s) => ({ ...s, mistakes: s.mistakes + 1 }))
    setResync((r) => r + 1)
    const idea = openingMoveIdea(theory.fen, theory.move.san, last ?? undefined)
    setFeedback({ kind: 'wrong', san: move.san, why: null, idea })
    const afterTheory = new Chess(theory.fen)
    afterTheory.move(theory.move.san)
    Promise.all([evaluatePosition(chess.fen()), evaluatePosition(afterTheory.fen())])
      .then(([played, best]) => {
        const { verdict } = judgeWrong(played.eval, best.eval, side)
        const reply = played.bestMove?.san
        const what = explainOpeningMove(theory.fen, move.san, last ?? undefined)
        const value = evalWords(played.eval, side)
        const why =
          verdict === 'similar'
            ? `${move.san} ist laut Stockfish ähnlich gut (${value}), gehört aber nicht zur Theorie dieser Variante. Hier lernst du die Hauptlinie.`
            : `${what} Stockfish sieht danach ${value} statt ${evalWords(best.eval, side)}${
                verdict === 'bad' ? ' – ein klarer Nachteil' : ' – das kostet etwas'
              }${reply ? `; der Gegner antwortet am besten mit ${reply}` : ''}.`
        setFeedback((f) => (f.kind === 'wrong' && f.san === move.san ? { ...f, why } : f))
      })
      .catch(() =>
        setFeedback((f) =>
          f.kind === 'wrong' && f.san === move.san
            ? { ...f, why: 'Ohne Engine im Backend kann ich nicht sagen, was der Zug kostet.' }
            : f,
        ),
      )
  }

  const shapes: DrawShape[] = []
  if (playerTurn && theory && hint >= 1)
    shapes.push({ orig: theory.move.from as Key, brush: 'green' })
  if (playerTurn && theory && hint >= 2)
    shapes.push({ orig: theory.move.from as Key, dest: theory.move.to as Key, brush: 'green' })

  // The opponent's last theory move, explained too: both sides of the line matter.
  const reply = ply > 0 && sideAt(ply - 1) !== side ? steps[ply - 1] : null
  const replyText = reply
    ? explainOpeningMove(reply.fen, reply.move.san, ply > 1 ? steps[ply - 2].move : undefined)
    : null

  const moveNo = Math.floor(ply / 2) + 1
  const total = Math.ceil(steps.length / 2)

  return (
    <div className="trainer-run">
      <div className="trainer-board">
        <ChessBoard
          key={resync}
          fen={fen}
          orientation={side}
          turnColor={sideAt(ply)}
          dests={playerTurn ? legalDests(position) : new Map()}
          lastMove={last ? [last.from, last.to] : undefined}
          inCheck={position.inCheck()}
          onMove={onMove}
          shapes={shapes}
        />
      </div>
      <div className="trainer-side">
        <div className="trainer-progress">
          <span>
            {finished ? 'Linie geschafft' : `Zug ${Math.min(moveNo, total)} von ${total}`}
          </span>
          <span className="trainer-bar" aria-hidden>
            <span style={{ width: `${steps.length ? (ply / steps.length) * 100 : 0}%` }} />
          </span>
          <span className="trainer-score">
            {stats.mistakes} Fehler · {stats.hints} Hinweise
          </span>
        </div>

        <ol className="trainer-moves">
          {line.slice(0, ply).map((san, i) => (
            <li key={i} className={plies[i]?.book ? undefined : 'engine-ply'}>
              {i % 2 === 0 && <span className="theory-num">{i / 2 + 1}.</span>}
              {formatSan(san, settings.notation)}
            </li>
          ))}
          {!finished && <li className="trainer-next">{playerTurn ? '?' : '…'}</li>}
        </ol>

        <TrainerFeedback feedback={feedback} playerTurn={playerTurn} isBook={isBook} />
        {reply && replyText && feedback.kind !== 'wrong' && (
          <p className="trainer-reply">
            <strong>
              Gegner {Math.ceil(ply / 2)}
              {sideAt(ply - 1) === 'white' ? '.' : '…'}{' '}
              {formatSan(reply.move.san, settings.notation)}:
            </strong>{' '}
            {replyText}
          </p>
        )}

        {finished ? (
          <div className="trainer-done">
            <strong>
              {stats.mistakes === 0 && stats.hints === 0
                ? 'Fehlerfrei! Die Linie sitzt.'
                : `Geschafft – mit ${stats.mistakes} Fehlern und ${stats.hints} Hinweisen.`}
            </strong>
            <button className="opening-play" onClick={onRestart}>
              ↺ Nochmal
            </button>
          </div>
        ) : (
          <div className="trainer-actions">
            <button
              className="trainer-hint"
              disabled={!playerTurn || hint >= 2}
              onClick={() => {
                setHint(hint + 1)
                setStats((s) => ({ ...s, hints: s.hints + 1 }))
              }}
            >
              💡 {hint === 0 ? 'Hinweis' : hint === 1 ? 'Zug zeigen' : 'Zug gezeigt'}
            </button>
            <button className="trainer-restart" onClick={onRestart}>
              ↺ Neu starten
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function TrainerFeedback({
  feedback,
  playerTurn,
  isBook,
}: {
  feedback: Feedback
  playerTurn: boolean
  isBook: boolean
}) {
  if (feedback.kind === 'wrong')
    return (
      <div className="trainer-feedback is-wrong" aria-live="polite">
        <strong>✕ {feedback.san} ist nicht der Theoriezug – zurückgesetzt.</strong>
        <p>{feedback.why ?? 'Stockfish rechnet …'}</p>
        <p className="trainer-idea">
          <span>Idee des richtigen Zugs:</span> {feedback.idea}
        </p>
        {feedback.why && <SpeakButton text={`${feedback.why} ${feedback.idea}`} />}
      </div>
    )
  if (feedback.kind === 'right' || feedback.kind === 'done')
    return (
      <div className="trainer-feedback is-right" aria-live="polite">
        <strong>✓ Richtig!</strong>
        <p>
          {feedback.text}
          {feedback.engine && <em className="engine-note"> (Fortsetzung von Stockfish)</em>}
        </p>
      </div>
    )
  return (
    <div className="trainer-feedback" aria-live="polite">
      <p>
        {playerTurn
          ? `Du bist dran: Finde den ${isBook ? 'Theoriezug' : 'besten Zug (Stockfish)'}.`
          : 'Der Gegner zieht …'}
      </p>
    </div>
  )
}
