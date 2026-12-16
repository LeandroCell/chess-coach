import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, type Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MISTAKE_INFO, type Mistake } from '../analysis/classification.ts'
import { EvalBar } from '../analysis/EvalBar.tsx'
import type { EvalPoint } from '../analysis/evalBar.ts'
import { evaluatePosition } from '../analysis/evaluate.ts'
import { useEvaluation } from '../analysis/useEvaluation.ts'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { PromotionPicker } from '../board/PromotionPicker.tsx'
import {
  gameStatus,
  legalDests,
  materialInfo,
  needsPromotion,
  playMove,
  replay,
  toSide,
  type PlayedMove,
  type PromotionPiece,
  type Side,
} from '../board/game.ts'
import { MoveList, MoveNav } from '../board/MoveList.tsx'
import { detectOpening } from '../board/openings.ts'
import { PlayerBar } from '../board/PlayerBar.tsx'
import { WinCelebration } from '../board/WinCelebration.tsx'
import '../board/play.css'
import '../games/opening.css'
import { formatSan } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { SpeakButton } from '../explain/SpeakButton.tsx'
import { prepareVoice, speak, stopSpeaking } from '../explain/speech.ts'
import { VoiceStatus } from '../explain/VoiceStatus.tsx'
import { fetchBotMove } from './botMove.ts'
import { engineNote, useBotEngines } from './botEngines.ts'
import { BOTS, botFor } from './bots.ts'
import { classifyMove, coachEloFor, coachSays, strengthLabel } from './coach.ts'
import { useMyRating } from './useMyRating.ts'
import './coach.css'
import { CoachReview } from './CoachReview.tsx'
import {
  buildReview,
  reviewSpeech,
  reviewSummary,
  type CoachMistake,
  type ReviewItem,
} from './review.ts'

type Review =
  | { kind: 'none' }
  | { kind: 'loading'; done: number; total: number }
  | { kind: 'ready'; summary: string; items: ReviewItem[] }
  | { kind: 'failed'; message: string }

interface Message {
  id: number
  text: string
  /** Colour of a move verdict, if the message is one. */
  kind?: Mistake | 'best'
}

type Hint = { stage: 0 } | { stage: 1 | 2; from: Square; to: Square; san: string }

const other = (side: Side): Side => (side === 'white' ? 'black' : 'white')

/** Thinking time so the coach does not answer instantly. */
const BOT_DELAY_MS = 450

/** How often the coach chats after its move. */
const SMALL_TALK_CHANCE = 0.2

/**
 * Play against the coach: Stockfish via the backend picks its moves (weakened by the
 * chosen Elo), comments on yours and gives hints on request.
 */
/**
 * A game on the free board. `coach`: the coach plays a bit stronger than your
 * rating. `bots`: you pick one of the bots (bots.ts), which sets the strength.
 */
export function CoachGame({
  variant,
  modeSwitch,
}: {
  variant: 'coach' | 'bots'
  modeSwitch: ReactNode
}) {
  const { settings, update } = useSettings()
  const [userColor, setUserColor] = useState<Side | null>(null)
  const rating = useMyRating()
  // Bots: the chosen one; old stored values snap to the nearest bot.
  const [botElo, setBotElo] = useState(() => botFor(settings.coachElo).elo)
  const bot = botFor(botElo)
  const elo = variant === 'bots' ? bot.elo : coachEloFor(rating)
  const [moves, setMoves] = useState<PlayedMove[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [thinking, setThinking] = useState(false)
  /** Bumped on new game, take-back and resign: drops a queued premove. */
  const [premoveReset, setPremoveReset] = useState(0)
  const [hint, setHint] = useState<Hint>({ stage: 0 })
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null,
  )
  const [error, setError] = useState<string | null>(null)
  /** Your mistakes so far (a ref, so async callbacks see the latest); explained only after the game. */
  const mistakesRef = useRef<CoachMistake[]>([])
  /** Your colour for async callbacks that were created before the game started. */
  const colorRef = useRef<Side | null>(null)
  const [resigned, setResigned] = useState(false)
  const [review, setReview] = useState<Review>({ kind: 'none' })
  /** Review item shown on the board instead of the final position. */
  const [viewing, setViewing] = useState<ReviewItem | null>(null)
  /** Earlier position being looked at (ply), or null for the live game. Only looking, nothing is undone. */
  const [browseState, setBrowseState] = useState<{ ply: number; at: number } | null>(null)
  const [flipped, setFlipped] = useState(false)
  /** Bumped on every new game, so answers for an old game are dropped. */
  const gameRef = useRef(0)
  const countRef = useRef(0)

  const chess = useMemo(() => replay(moves), [moves])
  const fen = chess.fen()
  const status = gameStatus(chess)
  const turn = toSide(chess.turn())
  const material = materialInfo(chess)
  const opening = useMemo(() => detectOpening(moves), [moves])
  const last = moves.at(-1)
  const lastMove = useMemo<[Square, Square] | undefined>(
    () => (last ? [last.from, last.to] : undefined),
    [last],
  )
  // Tied to the game length: any new move (yours or the coach's) brings you back live.
  const browse = browseState?.at === moves.length ? browseState.ply : null
  const setBrowse = (ply: number | null) =>
    setBrowseState(ply === null ? null : { ply, at: moves.length })
  const browsed = useMemo(
    () => (browse === null ? null : replay(moves.slice(0, browse))),
    [browse, moves],
  )
  const browsedLast = browse ? moves[browse - 1] : undefined
  const selectPly = (target: number) => setBrowse(target >= moves.length ? null : target)

  const playing = userColor !== null && !resigned && status.kind === 'playing'
  const over = userColor !== null && !playing
  const myTurn = playing && turn === userColor
  const dests = useMemo(
    () => (myTurn && !thinking && !pendingPromotion ? legalDests(chess) : new Map()),
    [chess, myTurn, thinking, pendingPromotion],
  )

  const speechOn = settings.speech
  /** Adds a chat message; read aloud (queued) unless `silent`. */
  const say = useCallback(
    (text: string, kind?: Message['kind'], silent = false) => {
      setMessages((list) => [...list, { id: ++countRef.current, text, kind }].slice(-30))
      if (speechOn && !silent) speak(text, { interrupt: false })
    },
    [speechOn],
  )
  useEffect(() => stopSpeaking, [])
  // Load the voice as soon as the coach is on screen, so the greeting after
  // "Partie starten" does not wait for the model.
  useEffect(() => {
    if (speechOn) prepareVoice()
  }, [speechOn])

  const fail = useCallback((e: unknown) => {
    setThinking(false)
    setError((e as Error).message)
  }, [])

  /** Coach's reply in the position after `played`. */
  async function botMove(played: PlayedMove[]) {
    const game = gameRef.current
    setThinking(true)
    try {
      const position = replay(played)
      if (position.moves().length === 0) return setThinking(false)
      // The backend plays at the chosen strength with the chosen engine (Maia or Stockfish).
      const uci = (await fetchBotMove(position.fen(), elo)).move.uci
      await new Promise((r) => setTimeout(r, BOT_DELAY_MS))
      if (game !== gameRef.current) return
      const next = playMove(
        played,
        uci.slice(0, 2) as Square,
        uci.slice(2, 4) as Square,
        (uci[4] as PromotionPiece | undefined) ?? undefined,
      )
      if (!next) return setThinking(false)
      setMoves(next)
      setThinking(false)
      say(coachSays.botMove(formatSan(next.at(-1)!.san, settings.notation)), undefined, true)
      if (gameStatus(replay(next)).kind !== 'playing') return announceEnd(next)
      // Now and then a bit of small talk, never a word about the position.
      if (played.length > 1 && Math.random() < SMALL_TALK_CHANCE) say(coachSays.smallTalk())
    } catch (e) {
      if (game === gameRef.current) fail(e)
    }
  }

  function announceEnd(played: PlayedMove[]) {
    const s = gameStatus(replay(played))
    if (s.kind === 'checkmate')
      say(s.winner === colorRef.current ? coachSays.win() : coachSays.loss())
    else if (s.kind === 'draw') say(coachSays.draw())
    void startReview()
  }

  /** After the game: explain the mistakes with fresh, longer engine lines. */
  async function startReview() {
    const game = gameRef.current
    const mover = colorRef.current
    if (!mover) return
    const list = mistakesRef.current
    if (list.length > 0) say(coachSays.reviewLoading)
    setReview({ kind: 'loading', done: 0, total: list.length })
    try {
      const items = await buildReview(
        list,
        mover,
        (san) => formatSan(san, settings.notation),
        (done, total) => game === gameRef.current && setReview({ kind: 'loading', done, total }),
      )
      if (game !== gameRef.current) return
      const summary = reviewSummary(list, items)
      setReview({ kind: 'ready', summary, items })
      if (settings.speech) {
        // The whole review, in the order it is shown.
        speak(summary, { interrupt: false })
        for (const item of items) speak(reviewSpeech(item), { interrupt: false })
      }
    } catch (e) {
      if (game === gameRef.current) setReview({ kind: 'failed', message: (e as Error).message })
    }
  }

  function start() {
    const color: Side =
      settings.coachColor === 'random'
        ? Math.random() < 0.5
          ? 'white'
          : 'black'
        : settings.coachColor
    gameRef.current++
    setPremoveReset((n) => n + 1)
    if (variant === 'bots') update({ coachElo: bot.elo })
    if (settings.speech) prepareVoice()
    colorRef.current = color
    mistakesRef.current = []
    setUserColor(color)
    setMoves([])
    setHint({ stage: 0 })
    setError(null)
    setResigned(false)
    setReview({ kind: 'none' })
    setViewing(null)
    const greeting = coachSays.greet(
      variant === 'bots' ? bot.greeting : coachSays.coachHello(elo, rating),
      color,
    )
    setMessages([{ id: ++countRef.current, text: greeting }])
    if (settings.speech) speak(greeting)
    if (color === 'black') void botMove([])
  }

  async function commit(from: Square, to: Square, promotion?: PromotionPiece) {
    const next = playMove(moves, from, to, promotion)
    if (!next || !userColor) return
    const game = gameRef.current
    setMoves(next)
    setHint({ stage: 0 })
    setError(null)

    setThinking(true)
    try {
      const [before, after] = await Promise.all([
        evaluatePosition(fen),
        evaluatePosition(replay(next).fen()),
      ])
      if (game !== gameRef.current) return
      const played = next.at(-1)!
      const uci = `${from}${to}${played.promotion ?? ''}`
      const bestBefore = before.bestMove
      if (bestBefore && bestBefore.uci === uci) {
        say(coachSays.best(formatSan(played.san, settings.notation)), 'best')
      } else {
        const kind = classifyMove(before.winPercent, after.winPercent, userColor)
        if (kind && bestBefore) {
          // Only a roast now; which move was better comes in the review.
          mistakesRef.current = [
            ...mistakesRef.current,
            {
              ply: next.length,
              fenBefore: fen,
              played: played.san,
              playedUci: uci,
              best: bestBefore.san,
              bestUci: bestBefore.uci,
              evalPlayed: after.eval,
              kind,
            },
          ]
          say(coachSays.roast(kind), kind)
        } else if (Math.random() < 0.25) {
          say(coachSays.good())
        }
      }
      if (gameStatus(replay(next)).kind !== 'playing') {
        setThinking(false)
        return announceEnd(next)
      }
      await botMove(next)
    } catch (e) {
      if (game === gameRef.current) fail(e)
    }
  }

  function handleMove(from: Square, to: Square) {
    if (needsPromotion(chess, from, to)) setPendingPromotion({ from, to })
    else void commit(from, to)
  }

  async function askHint() {
    if (!myTurn) return
    if (hint.stage === 1) {
      setHint({ ...hint, stage: 2 })
      say(coachSays.hintMove(formatSan(hint.san, settings.notation)))
      return
    }
    try {
      const best = (await evaluatePosition(fen)).bestMove
      if (!best) return
      const from = best.uci.slice(0, 2) as Square
      setHint({ stage: 1, from, to: best.uci.slice(2, 4) as Square, san: best.san })
      say(coachSays.hintPiece(chess.get(from)?.type ?? '', from))
    } catch (e) {
      fail(e)
    }
  }

  function takeBack() {
    // Back to the user's last turn: their move and the coach's answer.
    const keep = Math.max(0, turn === userColor ? moves.length - 2 : moves.length - 1)
    gameRef.current++
    setPremoveReset((n) => n + 1)
    mistakesRef.current = mistakesRef.current.filter((m) => m.ply <= keep)
    setThinking(false)
    setMoves(moves.slice(0, keep))
    setHint({ stage: 0 })
    say(coachSays.takeBack())
  }

  function resign() {
    gameRef.current++
    setPremoveReset((n) => n + 1)
    setThinking(false)
    setResigned(true)
    say(coachSays.resign())
    void startReview()
  }

  const shapes = useMemo<DrawShape[]>(() => {
    // Review: what you played (red) and what was better (green).
    if (viewing) {
      const arrow = (uci: string, brush: string): DrawShape => ({
        orig: uci.slice(0, 2) as Key,
        dest: uci.slice(2, 4) as Key,
        brush,
      })
      return [arrow(viewing.playedUci, 'red'), arrow(viewing.bestUci, 'green')]
    }
    if (hint.stage === 0 || browse !== null) return []
    if (hint.stage === 1) return [{ orig: hint.from as Key, brush: 'green' }]
    return [{ orig: hint.from as Key, dest: hint.to as Key, brush: 'green' }]
  }, [hint, viewing, browse])

  // No evaluation while playing: that would give the game away. After it, yes.
  const showEval = settings.showEvalBar && over
  const boardFen = viewing?.fenBefore ?? browsed?.fen() ?? fen
  const live = useEvaluation(showEval ? boardFen : null)
  const evalPoint: EvalPoint | null =
    status.kind === 'checkmate' && !viewing
      ? { eval: { mate: 0 }, winPercent: status.winner === 'white' ? 100 : 0 }
      : live.point

  const [celebratedFen, setCelebratedFen] = useState<string | null>(null)
  const endCelebration = useCallback(() => setCelebratedFen(fen), [fen])
  const celebrate =
    settings.winCelebration &&
    status.kind === 'checkmate' &&
    status.winner === userColor &&
    celebratedFen !== fen

  const baseOrientation: Side = userColor ?? (settings.coachColor === 'black' ? 'black' : 'white')
  const orientation: Side = flipped ? other(baseOrientation) : baseOrientation
  const bar = (side: Side) => (
    <PlayerBar
      name={
        side === userColor
          ? 'Du'
          : userColor
            ? variant === 'bots'
              ? `${bot.face} ${bot.name} (${elo})`
              : `Coach (${elo})`
            : side === 'white'
              ? 'Weiß'
              : 'Schwarz'
      }
      side={side}
      captured={material.captured[side]}
      lead={material.lead[side]}
      active={status.kind === 'playing' && turn === side && userColor !== null}
    />
  )

  return (
    // During a game: coach talk | board | moves, like the game replay. The setup keeps two columns.
    <section className={userColor === null ? 'play' : 'play play-replay'}>
      {userColor !== null && (
        <aside className="play-panel replay-analysis coach-talk" aria-label="Coach">
          <header className="panel-header">
            {over && review.kind !== 'none' ? 'Nachbesprechung' : 'Coach'}
          </header>
          {over && review.kind !== 'none' ? (
            <CoachReview review={review} viewing={viewing} onView={setViewing} />
          ) : (
            <Chat messages={messages} thinking={thinking} error={error} />
          )}
        </aside>
      )}

      <div className={`play-board-column${showEval ? ' with-eval' : ''}`}>
        {bar(other(orientation))}
        <div className="board-row">
          {showEval && (
            <EvalBar
              point={evalPoint}
              turn={viewing ? toSide(new Chess(viewing.fenBefore).turn()) : turn}
              orientation={orientation}
              emptyHint={live.error ?? 'Bewertung lädt …'}
            />
          )}
          <div className="play-board">
            <ChessBoard
              key={pendingPromotion ? 'promoting' : 'normal'}
              fen={boardFen}
              orientation={orientation}
              turnColor={turn}
              // While looking back the board stays interactive but offers no moves (see PuzzlePage).
              dests={viewing ? undefined : browse !== null ? new Map() : dests}
              lastMove={
                viewing
                  ? undefined
                  : browse !== null
                    ? browsedLast && [browsedLast.from, browsedLast.to]
                    : lastMove
              }
              inCheck={!viewing && (browsed ?? chess).inCheck()}
              onMove={handleMove}
              shapes={shapes}
              premove={
                settings.premoves && playing && !viewing && browse === null ? userColor : undefined
              }
              premoveReset={premoveReset}
            />
            {pendingPromotion && (
              <PromotionPicker
                square={pendingPromotion.to}
                color={turn}
                orientation={orientation}
                onPick={(piece) => {
                  setPendingPromotion(null)
                  void commit(pendingPromotion.from, pendingPromotion.to, piece)
                }}
                onCancel={() => setPendingPromotion(null)}
              />
            )}
            {celebrate && (
              <WinCelebration
                title="Checkmate!"
                subtitle="Du schlägst den Coach"
                onDone={endCelebration}
              />
            )}
          </div>
        </div>
        {bar(orientation)}
      </div>

      <aside className={userColor === null ? 'play-panel' : 'play-panel replay-moves'}>
        <header className="panel-header">{modeSwitch}</header>

        {userColor === null ? (
          <CoachSetup
            variant={variant}
            elo={elo}
            rating={rating}
            onBot={setBotElo}
            onStart={start}
          />
        ) : (
          <>
            {opening && (
              <p className="panel-opening">
                <span className="opening-label">
                  <span className="opening-family">{opening.split(': ')[0]}</span>
                  {opening.includes(': ') && (
                    <span className="opening-variation">{opening.split(': ')[1]}</span>
                  )}
                </span>
              </p>
            )}

            <div className="panel-moves coach-moves">
              <MoveList moves={moves} ply={browse ?? moves.length} onSelect={selectPly} />
            </div>

            <MoveNav
              ply={browse ?? moves.length}
              last={moves.length}
              onSelect={selectPly}
              onFlip={() => setFlipped((f) => !f)}
            />
            {browse !== null && (
              <button className="browse-live" onClick={() => setBrowse(null)}>
                {browse === 0 ? 'Startstellung' : `Zug ${Math.ceil(browse / 2)}`} – zurück zur
                Partie ⏭
              </button>
            )}

            <div className="panel-actions coach-actions">
              {playing ? (
                <>
                  <button
                    className="hint-button"
                    onClick={() => void askHint()}
                    disabled={!myTurn || thinking}
                  >
                    💡 {hint.stage === 1 ? 'Zeigen' : 'Tipp'}
                  </button>
                  <button
                    onClick={takeBack}
                    disabled={moves.length < (userColor === 'white' ? 1 : 2)}
                  >
                    ↶ Zurück
                  </button>
                  <button onClick={resign}>Aufgeben</button>
                  <button
                    className="speech-toggle"
                    title={settings.speech ? 'Sprachausgabe aus' : 'Sprachausgabe an'}
                    aria-pressed={settings.speech}
                    onClick={() => {
                      if (settings.speech) stopSpeaking()
                      update({ speech: !settings.speech })
                    }}
                  >
                    {settings.speech ? '🔊' : '🔇'}
                  </button>
                </>
              ) : (
                <>
                  <button className="hint-button" onClick={() => setUserColor(null)}>
                    Neue Partie
                  </button>
                  {viewing && <button onClick={() => setViewing(null)}>Zur Endstellung</button>}
                </>
              )}
            </div>
          </>
        )}
      </aside>
    </section>
  )
}

function CoachSetup({
  variant,
  elo,
  rating,
  onBot,
  onStart,
}: {
  variant: 'coach' | 'bots'
  elo: number
  rating: number | null
  onBot: (elo: number) => void
  onStart: () => void
}) {
  const { settings, update } = useSettings()
  const engines = useBotEngines()
  const bot = botFor(elo)
  // The engine is not chosen: 'auto' plays the most human-like one for this strength.
  const note = engineNote(engines, 'auto', elo)
  return (
    <div className="coach-setup">
      {variant === 'coach' ? (
        <div className="bot-profile">
          <span className="bot-face" aria-hidden>
            ♞
          </span>
          <div>
            <p className="bot-name">
              <strong>Coach</strong> <span className="bot-elo">{elo}</span>
              <span className="coach-level">{strengthLabel(elo)}</span>
            </p>
            <p className="bot-story">
              {rating
                ? `Spielt etwas stärker als du (du: ${rating}). `
                : 'Spielt mit 400, bis deine Wertung bekannt ist. '}
              Während der Partie gibt es nur Sprüche, danach die ehrliche Nachbesprechung. Wenn du
              hängst, drück auf Tipp.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="bot-profile">
            <span className="bot-face" aria-hidden>
              {bot.face}
            </span>
            <div>
              <p className="bot-name">
                <strong>{bot.name}</strong> <span className="bot-elo">{bot.elo}</span>
                <span className="coach-level">{strengthLabel(bot.elo)}</span>
              </p>
              <p className="bot-tagline">{bot.tagline}</p>
              <p className="bot-story">{bot.story}</p>
            </div>
          </div>

          <div className="coach-field">
            <span className="coach-field-head">Gegner wählen</span>
            <div className="bot-grid" role="radiogroup" aria-label="Bot">
              {BOTS.map((b) => (
                <button
                  key={b.elo}
                  role="radio"
                  aria-checked={b.elo === bot.elo}
                  className={`bot-tile${b.elo === bot.elo ? ' active' : ''}`}
                  title={`${b.name}, ${b.elo}: ${b.tagline}`}
                  onClick={() => onBot(b.elo)}
                >
                  <span className="bot-tile-face" aria-hidden>
                    {b.face}
                  </span>
                  <span className="bot-tile-name">{b.name}</span>
                  <span className="bot-tile-elo">{b.elo}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      {note && <p className="coach-note">{note}</p>}

      <div className="coach-field">
        <span className="coach-field-head">Du spielst</span>
        <div className="segmented">
          {(
            [
              ['white', 'Weiß'],
              ['random', 'Zufall'],
              ['black', 'Schwarz'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={settings.coachColor === id ? 'active' : undefined}
              aria-pressed={settings.coachColor === id}
              onClick={() => update({ coachColor: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <button className="coach-start" onClick={onStart}>
        Partie starten
      </button>
    </div>
  )
}

function Chat({
  messages,
  thinking,
  error,
}: {
  messages: Message[]
  thinking: boolean
  error: string | null
}) {
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [messages.length, thinking])

  return (
    <div className="coach-chat" aria-live="polite">
      {messages.map((m) => (
        <div key={m.id} className="coach-line">
          <span className="coach-avatar" aria-hidden>
            ♞
          </span>
          <p className={`coach-bubble${m.kind ? ` bubble-${m.kind} move-${m.kind}` : ''}`}>
            {m.kind && m.kind !== 'best' && (
              <span className="move-mark">{MISTAKE_INFO[m.kind].symbol} </span>
            )}
            {m.text}
            <SpeakButton text={m.text} />
          </p>
        </div>
      ))}
      {thinking && (
        <div className="coach-line">
          <span className="coach-avatar" aria-hidden>
            ♞
          </span>
          <p className="coach-bubble coach-typing" aria-label="Coach denkt nach">
            <span />
            <span />
            <span />
          </p>
        </div>
      )}
      <VoiceStatus />
      {error && <p className="coach-error">{error}</p>}
      <div ref={endRef} />
    </div>
  )
}
