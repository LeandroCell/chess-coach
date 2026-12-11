import type { DailyPlan, DailyTask, PlayerProfile } from '../api/schema.gen.ts'
import type { PuzzleStart } from '../puzzles/puzzle.ts'
import { myUsername } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { motifName } from '../stats/records.ts'
import { Sparkline } from '../stats/Sparkline.tsx'
import { useProfile } from '../stats/useProfile.ts'
import '../stats/stats.css'
import {
  accuracyTrend,
  dayProgress,
  nextTask,
  PHASE_NAMES,
  phaseErrors,
  taskDone,
  taskStart,
  taskText,
  timeTroubleRates,
  weakestPhase,
} from './daily.ts'
import './dashboard.css'
import { useDaily } from './useDaily.ts'

const dayFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** Start page: today's training plan and what the profile says to work on. */
export function DashboardPage({ onTrain }: { onTrain: (start: PuzzleStart) => void }) {
  const { settings } = useSettings()
  const daily = useDaily()
  const profile = useProfile(myUsername(settings))

  return (
    <section className="dashboard">
      {daily.kind === 'loading' && <p className="hint">Tagesplan wird geladen …</p>}
      {daily.kind === 'error' && (
        <p className="stats-error">Tagesplan nicht verfügbar: {daily.message}</p>
      )}
      {daily.kind === 'ready' && <DailyCard plan={daily.plan} onTrain={onTrain} />}
      {profile ? (
        <ProfileCard profile={profile} onTrain={onTrain} />
      ) : (
        !myUsername(settings) && (
          <p className="hint">
            Trag in den Einstellungen deinen Chess.com-Namen ein, dann erscheint hier dein Profil.
          </p>
        )
      )}
    </section>
  )
}

function DailyCard({ plan, onTrain }: { plan: DailyPlan; onTrain: (start: PuzzleStart) => void }) {
  const progress = dayProgress(plan)
  const next = nextTask(plan)
  const review = plan.tasks.find((t) => t.kind === 'review')
  const extraReviews = review ? plan.reviewsDue - (review.target - review.done) : 0
  const date = new Date(`${plan.date}T12:00:00`)

  return (
    <article className="daily-card">
      <header className="daily-head">
        <div
          className="daily-ring"
          style={{ '--p': `${progress.share * 360}deg` } as React.CSSProperties}
          role="img"
          aria-label={`${progress.done} von ${progress.target} Puzzles erledigt`}
        >
          <span>
            <strong>{progress.done}</strong>/{progress.target}
          </span>
        </div>
        <div className="daily-title">
          <h2>Dein Training heute</h2>
          <p className="daily-date">{dayFormat.format(date)}</p>
          <p className="daily-status">
            {next
              ? `Noch ${progress.target - progress.done} Puzzles, dann ist der Tag geschafft.`
              : 'Alles erledigt für heute. Stark!'}
          </p>
        </div>
        {next && (
          <button className="daily-go" onClick={() => onTrain(taskStart(next))}>
            {progress.done === 0 ? 'Loslegen' : 'Weitermachen'}: {taskText(next).title}
          </button>
        )}
      </header>

      <ol className="daily-tasks">
        {plan.tasks.map((task, i) => (
          <TaskRow key={i} task={task} onTrain={onTrain} />
        ))}
      </ol>

      {extraReviews > 0 && (
        <p className="daily-note">
          {extraReviews === 1
            ? '1 weitere eigene Stellung ist fällig'
            : `${extraReviews} weitere eigene Stellungen sind fällig`}{' '}
          – unter Puzzles → „Eigene Fehler“ kannst du sie gleich mitmachen.
        </p>
      )}
    </article>
  )
}

function TaskRow({ task, onTrain }: { task: DailyTask; onTrain: (start: PuzzleStart) => void }) {
  const { title, why } = taskText(task)
  const done = taskDone(task)
  const share = task.target === 0 ? 1 : Math.min(task.done, task.target) / task.target
  return (
    <li className={done ? 'daily-task task-done' : 'daily-task'}>
      <span className="task-check" aria-hidden>
        {done ? '✓' : ''}
      </span>
      <div className="task-main">
        <strong>{title}</strong>
        <span className="task-why">{why}</span>
        <span className="task-bar" aria-hidden>
          <span style={{ width: `${share * 100}%` }} />
        </span>
      </div>
      <span className="task-count">
        {Math.min(task.done, task.target)}/{task.target}
      </span>
      <button className="task-start" onClick={() => onTrain(taskStart(task))}>
        {done ? 'Mehr' : 'Starten'}
      </button>
    </li>
  )
}

const pct = (n: number) => `${Math.round(n)} %`

function ProfileCard({
  profile,
  onTrain,
}: {
  profile: PlayerProfile
  onTrain: (start: PuzzleStart) => void
}) {
  const trend = accuracyTrend(profile)
  const phases = phaseErrors(profile)
  const worst = weakestPhase(profile)
  const maxPer10 = Math.max(...phases.map((p) => p.per10 ?? 0), 0.1)
  const motifs = [...profile.motifs].sort((a, b) => b.missed - a.missed).slice(0, 3)
  const time = timeTroubleRates(profile)

  return (
    <article className="profile-card">
      <header className="stats-heading">
        <h2>Dein Profil</h2>
        <span className="stats-count">
          {profile.gamesAnalyzed} von {profile.gamesTotal} Partien analysiert
        </span>
      </header>

      <div className="profile-grid">
        <section className="profile-box">
          <h3>Genauigkeit</h3>
          <p className="profile-big">
            {profile.averageAccuracy === null ? '–' : pct(profile.averageAccuracy)}
          </p>
          {trend && (
            <p className={trend.change >= 0 ? 'profile-trend up' : 'profile-trend down'}>
              {trend.change >= 0 ? '▲' : '▼'} {Math.abs(trend.change).toFixed(1)} Punkte in den
              letzten Partien
            </p>
          )}
          <Sparkline values={profile.accuracyHistory.slice(-30).map((p) => p.accuracy)} />
        </section>

        <section className="profile-box">
          <h3>Fehler pro 10 Züge</h3>
          <ul className="phase-bars">
            {phases.map(({ phase, per10 }) => (
              <li key={phase} className={phase === worst ? 'phase-worst' : undefined}>
                <span>{PHASE_NAMES[phase]}</span>
                <span className="phase-track" aria-hidden>
                  <span style={{ width: `${((per10 ?? 0) / maxPer10) * 100}%` }} />
                </span>
                <span className="phase-value">{per10 === null ? '–' : per10.toFixed(1)}</span>
              </li>
            ))}
          </ul>
          {worst && (
            <p className="profile-note">
              Im <strong>{PHASE_NAMES[worst]}</strong> passieren dir die meisten Fehler.
            </p>
          )}
        </section>

        <section className="profile-box">
          <h3>Oft übersehen</h3>
          {motifs.length === 0 ? (
            <p className="profile-note">Noch keine Motive – erst ein paar Partien analysieren.</p>
          ) : (
            <ul className="motif-train">
              {motifs.map((m) => (
                <li key={m.motif}>
                  <span>{motifName(m.motif)}</span>
                  <span className="motif-count">{m.missed}×</span>
                  <button onClick={() => onTrain({ source: 'lichess', theme: m.motif })}>
                    Üben
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="profile-box">
          <h3>Zeitnot</h3>
          {time ? (
            <>
              <p className="profile-big">{pct(time.trouble)}</p>
              <p className="profile-note">
                Fehler in Zeitnot, sonst {pct(time.otherwise)}.{' '}
                {time.trouble > time.otherwise
                  ? 'Unter Druck wird es deutlich wackliger.'
                  : 'Unter Druck bleibst du ruhig.'}
                {profile.timeTrouble.gamesLostOnTime > 0 &&
                  ` ${profile.timeTrouble.gamesLostOnTime}× auf Zeit verloren.`}
              </p>
            </>
          ) : (
            <p className="profile-note">Kaum Züge in Zeitnot – gut eingeteilt.</p>
          )}
        </section>
      </div>
    </article>
  )
}
