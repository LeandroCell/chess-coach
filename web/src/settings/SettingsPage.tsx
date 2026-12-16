import type { Square } from 'chess.js'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiMode } from '../api/client.ts'
import { DataSourceBadge } from '../api/DataSourceBadge.tsx'
import { ChessBoard } from '../board/ChessBoard.tsx'
import { legalDests, playMove, replay, toSide, type PlayedMove } from '../board/game.ts'
import type { AutoImportState } from '../games/useAutoImport.ts'
import {
  ACCENTS,
  BACKDROPS,
  AUTO_IMPORT_MINUTES,
  BOARD_THEMES,
  NOTATIONS,
  PIECE_SETS,
  formatSan,
  type PieceSetId,
  type Settings,
} from './settings.ts'
import './settings.css'
import { setSpeechVoice, speak } from '../explain/speech.ts'
import { VOICES, type VoiceId, voiceById } from '../explain/voices.ts'
import { useSettings } from './useSettings.ts'
import { useMe } from '../games/useMe.ts'

/** Preview position: Italian Game, so pieces, captures and the last move are visible. */
const PREVIEW_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R b KQkq - 0 5'
const PREVIEW_LAST: [Square, Square] = ['d2', 'd3']

/** 4x4 swatch, light square top left like a8: true = dark square. */
const CHECKER = Array.from({ length: 16 }, (_, i) => (Math.floor(i / 4) + i) % 2 === 1)

const ANIMATIONS = [
  { ms: 0, label: 'Aus' },
  { ms: 120, label: 'Schnell' },
  { ms: 200, label: 'Normal' },
  { ms: 350, label: 'Gemütlich' },
]

/** Everything you can adjust; changes apply at once and are saved in this browser. */
export function SettingsPage({ imports }: { imports: AutoImportState }) {
  const { settings, update, reset } = useSettings()
  const me = useMe()

  return (
    <section className="settings">
      <PreviewBoard />

      <div className="settings-sections">
        <Card icon="▦" title="Brett" hint={`${BOARD_THEMES.length} Designs`}>
          <div className="theme-grid">
            {BOARD_THEMES.map((theme) => (
              <button
                key={theme.id}
                className={`theme-swatch${settings.boardTheme === theme.id ? ' selected' : ''}`}
                onClick={() => update({ boardTheme: theme.id })}
                aria-pressed={settings.boardTheme === theme.id}
              >
                <span className="theme-checker" aria-hidden>
                  {CHECKER.map((dark, i) => (
                    <span key={i} style={{ background: dark ? theme.dark : theme.light }} />
                  ))}
                </span>
                <span className="theme-name">{theme.name}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card icon="♞" title="Figuren" hint={`${PIECE_SETS.length} Stile`}>
          <div className="piece-sets">
            {PIECE_SETS.map((set) => (
              <button
                key={set.id}
                className={`piece-set${settings.pieceSet === set.id ? ' selected' : ''}`}
                onClick={() => update({ pieceSet: set.id })}
                aria-pressed={settings.pieceSet === set.id}
              >
                <PieceSample setId={set.id} />
                {settings.pieceSet === set.id && (
                  <span className="piece-set-check" aria-hidden>
                    ✓
                  </span>
                )}
                <strong>{set.name}</strong>
                <span className="muted">{set.hint}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card icon="⚙" title="Brett-Verhalten">
          <Toggle
            label="Bewertungsbalken neben dem Brett"
            checked={settings.showEvalBar}
            onChange={(showEvalBar) => update({ showEvalBar })}
          />
          <Toggle
            label="Besten Zug als Pfeil zeigen (Wiedergabe)"
            checked={settings.showBestMove}
            onChange={(showBestMove) => update({ showBestMove })}
          />
          <Toggle
            label="Sieg-Animation mit Konfetti"
            checked={settings.winCelebration}
            onChange={(winCelebration) => update({ winCelebration })}
          />
          <Toggle
            label="KI-Erklärung auf Knopfdruck bei Fehlern (Sprachmodell im Backend, mit Claude ein paar Cent)"
            checked={settings.llmExplain}
            onChange={(llmExplain) => update({ llmExplain })}
          />
          <Toggle
            label="Sprachausgabe: der Coach liest Erklärungen vor"
            checked={settings.speech}
            onChange={(speech) => update({ speech })}
          />
          <Row label="Stimme">
            <Segmented
              disabled={!settings.speech}
              options={VOICES.map((v) => ({
                value: v.id,
                label: `${v.gender === 'f' ? '♀' : '♂'} ${v.name}`,
                title: v.gender === 'f' ? 'weibliche Stimme' : 'männliche Stimme',
              }))}
              value={settings.coachVoice}
              onChange={(coachVoice) => {
                update({ coachVoice })
                setSpeechVoice(coachVoice)
                speak(voiceSample(coachVoice))
              }}
            />
          </Row>
          <Slider
            label="Lautstärke der Stimme"
            disabled={!settings.speech}
            min={0}
            max={3}
            step={0.1}
            value={settings.speechVolume}
            display={`${Math.round(settings.speechVolume * 100)} %`}
            onChange={(speechVolume) => update({ speechVolume })}
          />
          <Row label="">
            <button
              className="voice-test"
              disabled={!settings.speech}
              onClick={() => speak(voiceSample(settings.coachVoice))}
            >
              🔊 Probe hören
            </button>
          </Row>
          <Toggle
            label="Koordinaten anzeigen"
            checked={settings.coordinates}
            onChange={(coordinates) => update({ coordinates })}
          />
          <Slider
            label="Größe der Koordinaten"
            disabled={!settings.coordinates}
            min={0.7}
            max={1.5}
            step={0.1}
            value={settings.coordScale}
            display={`${Math.round(settings.coordScale * 100)} %`}
            onChange={(coordScale) => update({ coordScale })}
          />
          <Toggle
            label="Mögliche Züge als Punkte zeigen"
            checked={settings.showDests}
            onChange={(showDests) => update({ showDests })}
          />
          <Toggle
            label="Premoves: Zug vormerken, während der Coach noch überlegt"
            checked={settings.premoves}
            onChange={(premoves) => update({ premoves })}
          />
          <Toggle
            label="Letzten Zug markieren"
            checked={settings.highlightLastMove}
            onChange={(highlightLastMove) => update({ highlightLastMove })}
          />
          <Row label="Animation">
            <Segmented
              options={ANIMATIONS.map((a) => ({ value: a.ms, label: a.label }))}
              value={settings.animationMs}
              onChange={(animationMs) => update({ animationMs })}
            />
          </Row>
        </Card>

        <Card icon="✎" title="Züge">
          <Row label="Schreibweise">
            <Segmented
              options={NOTATIONS.map((n) => ({
                value: n.id,
                label: formatSan('Nf3', n.id),
                title: n.name,
              }))}
              value={settings.notation}
              onChange={(notation) => update({ notation })}
            />
          </Row>
          <Toggle
            label="Bedenkzeit pro Zug in der Zugliste"
            checked={settings.showMoveTimes}
            onChange={(showMoveTimes) => update({ showMoveTimes })}
          />
        </Card>

        <Card icon="✦" title="Hintergrund" hint={`${BACKDROPS.length} Designs`}>
          <div className="backdrop-grid">
            {BACKDROPS.map((backdrop) => (
              <button
                key={backdrop.id}
                className={`backdrop-tile${settings.backdrop === backdrop.id ? ' selected' : ''}`}
                onClick={() => update({ backdrop: backdrop.id })}
                aria-pressed={settings.backdrop === backdrop.id}
                title={backdrop.hint}
              >
                <span className="backdrop-preview" data-preview={backdrop.id} aria-hidden />
                <span className="theme-name">{backdrop.name}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card icon="◐" title="Darstellung">
          <Row label="Farbschema">
            <Segmented
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Hell' },
                { value: 'dark', label: 'Dunkel' },
              ]}
              value={settings.appTheme}
              onChange={(appTheme: Settings['appTheme']) => update({ appTheme })}
            />
          </Row>
          <Row label="Akzentfarbe">
            <div className="accent-row">
              {ACCENTS.map((accent) => (
                <button
                  key={accent.id}
                  className={`accent-dot${settings.accent === accent.id ? ' selected' : ''}`}
                  style={{ background: accent.color }}
                  title={accent.name}
                  aria-label={accent.name}
                  aria-pressed={settings.accent === accent.id}
                  onClick={() => update({ accent: accent.id })}
                />
              ))}
            </div>
          </Row>
        </Card>

        <Card icon="⇅" title="Partien und Import">
          <Row label="Chess.com-Name">
            <input
              className="text-input"
              value={settings.chesscomUsername}
              placeholder={import.meta.env.VITE_CHESSCOM_USERNAME || 'dein Name'}
              maxLength={50}
              onChange={(event) => update({ chesscomUsername: event.target.value })}
            />
          </Row>
          {me.mismatch && (
            <p className="settings-warning" role="status">
              „{me.mismatch.configured}“ kommt in keiner importierten Partie vor. In deinen Partien
              heißt du <strong>{me.mismatch.found}</strong> – die Seite nutzt deshalb diesen Namen.{' '}
              <button
                className="link-button"
                onClick={() => update({ chesscomUsername: me.mismatch!.found })}
              >
                Übernehmen
              </button>
            </p>
          )}
          <Toggle
            label="Neue Partien automatisch holen"
            checked={settings.autoImport}
            onChange={(autoImport) => update({ autoImport })}
          />
          <Row label="Prüfen alle … Minuten">
            <Segmented
              options={AUTO_IMPORT_MINUTES.map((m) => ({ value: m, label: String(m) }))}
              value={settings.autoImportMinutes}
              onChange={(autoImportMinutes) => update({ autoImportMinutes })}
              disabled={!settings.autoImport}
            />
          </Row>
          <ImportStatus imports={imports} />
          <DataSourceBadge />
          {apiMode === 'fixtures' && (
            <p className="muted small">
              Mit Beispieldaten gibt es keinen Import. Umschalten: <code>VITE_API_MODE=api</code> in{' '}
              <code>web/.env.local</code>.
            </p>
          )}
        </Card>

        <div className="settings-footer">
          <span className="muted small">Gespeichert nur in diesem Browser.</span>
          <button onClick={reset}>Alles zurücksetzen</button>
        </div>
      </div>
    </section>
  )
}

/** Small playable board showing every look setting live. */
function PreviewBoard() {
  const [moves, setMoves] = useState<PlayedMove[]>([])
  const chess = useMemo(() => replay(moves, PREVIEW_FEN), [moves])
  const dests = useMemo(() => legalDests(chess), [chess])
  const last = moves.at(-1)

  return (
    <aside className="settings-preview">
      <div className="settings-preview-board">
        <ChessBoard
          fen={chess.fen()}
          orientation="white"
          turnColor={toSide(chess.turn())}
          dests={dests}
          lastMove={last ? [last.from, last.to] : PREVIEW_LAST}
          inCheck={chess.inCheck()}
          onMove={(from, to) => setMoves((m) => playMove(m, from, to, 'q', PREVIEW_FEN) ?? m)}
        />
      </div>
      <div className="settings-preview-caption">
        <span className="muted small">Vorschau – zieh ruhig eine Figur</span>
        {moves.length > 0 && (
          <button className="link-button" onClick={() => setMoves([])}>
            zurücksetzen
          </button>
        )}
      </div>
    </aside>
  )
}

function ImportStatus({ imports }: { imports: AutoImportState }) {
  const { lastCheck, running, available } = imports
  let text = 'Noch nicht geprüft'
  if (!available) text = 'Nicht verfügbar (Backend-Modus und Chess.com-Name nötig)'
  else if (running) text = 'Prüft gerade …'
  else if (lastCheck?.error) text = `Fehler: ${lastCheck.error}`
  else if (lastCheck) {
    const time = lastCheck.at.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
    text =
      lastCheck.newGames > 0
        ? `${time} Uhr: ${lastCheck.newGames} neue Partie${lastCheck.newGames === 1 ? '' : 'n'}`
        : `${time} Uhr: alles aktuell`
  }
  return (
    <div className="import-status">
      <span className={lastCheck?.error ? 'import-error' : 'muted'}>{text}</span>
      <span className="import-actions">
        <button onClick={imports.checkNow} disabled={!available || running}>
          Jetzt prüfen
        </button>
        <button
          onClick={imports.importAll}
          disabled={!available || running}
          title="Holt alle Monate seit Beginn des Accounts; schon vorhandene Partien werden übersprungen"
        >
          Alle Partien holen
        </button>
      </span>
    </div>
  )
}

/** A white and a black knight in the given style (chessground's piece CSS needs `.cg-wrap piece`). */
function PieceSample({ setId }: { setId: PieceSetId }) {
  const ref = useRef<HTMLSpanElement>(null)
  // <piece> is chessground's own tag, unknown to React, so it is added directly to the DOM.
  useEffect(() => {
    const host = ref.current
    if (!host) return
    const pieces = ['white knight', 'black knight'].map((name) => {
      const piece = document.createElement('piece')
      piece.className = name
      return piece
    })
    host.replaceChildren(...pieces)
  }, [])
  return <span ref={ref} className={`cg-wrap piece-sample pieces-${setId}`} aria-hidden />
}

/* --- Small building blocks --- */

function Card({
  icon,
  title,
  hint,
  children,
}: {
  icon: string
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section className="settings-card">
      <h2>
        <span className="settings-icon" aria-hidden>
          {icon}
        </span>
        {title}
        {hint && <span className="settings-hint">{hint}</span>}
      </h2>
      {children}
    </section>
  )
}

/** What a voice says when tried out. */
const voiceSample = (id: VoiceId) =>
  `Hallo, ich bin ${voiceById(id).name}. Springer nach f3. Schöner Zug, aber die Dame hängt.`

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="settings-row">
      <span className="settings-label">{label}</span>
      {children}
    </div>
  )
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="settings-row">
      <label className="settings-label" htmlFor={id}>
        {label}
      </label>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        className={`switch${checked ? ' on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-knob" />
      </button>
    </div>
  )
}

function Slider({
  label,
  display,
  disabled,
  onChange,
  ...range
}: {
  label: string
  display: string
  disabled?: boolean
  min: number
  max: number
  step: number
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className={`settings-row${disabled ? ' disabled' : ''}`}>
      <span className="settings-label">{label}</span>
      <span className="slider">
        <input
          type="range"
          {...range}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="slider-value">{display}</span>
      </span>
    </div>
  )
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string; title?: string }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <div className={`segmented${disabled ? ' disabled' : ''}`} role="radiogroup">
      {options.map((option) => (
        <button
          key={option.value}
          role="radio"
          aria-checked={option.value === value}
          title={option.title}
          className={option.value === value ? 'selected' : ''}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
