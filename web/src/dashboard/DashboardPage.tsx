import type { DailyPlan, DailyTask } from '../api/schema.gen.ts'
import { ProfileInsights, type InsightActions } from '../profile/ProfileInsights.tsx'
import { myUsername } from '../settings/settings.ts'
import { useSettings } from '../settings/useSettings.ts'
import { useProfile } from '../stats/useProfile.ts'
import { dayProgress, nextTask, TASK_COLOR, taskDone, taskStart, taskText } from './daily.ts'
import './dashboard.css'
import { useDaily } from './useDaily.ts'

const dayFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** Start page: today's training plan and what the profile says to work on. */
export function DashboardPage({ actions }: { actions: InsightActions }) {
  const { settings } = useSettings()
  const daily = useDaily()
  const username = myUsername(settings)
  const profile = useProfile(username)

  return (
    <section className="dashboard">
      {daily.kind === 'loading' && <p className="hint">Tagesplan wird geladen …</p>}
      {daily.kind === 'error' && (
        <p className="stats-error">Tagesplan nicht verfügbar: {daily.message}</p>
      )}
      {daily.kind === 'ready' && <DailyCard plan={daily.plan} onTrain={actions.onTrain} />}

      <header className="dashboard-section">
        <h2>Dein Profil</h2>
        <span>Die ganze Auswertung steht unter Errungenschaften.</span>
      </header>
      {profile ? (
        <ProfileInsights profile={profile} mode="summary" actions={actions} />
      ) : (
        <p className="hint">
          {username
            ? 'Profil wird geladen …'
            : 'Trag in den Einstellungen deinen Chess.com-Namen ein, dann erscheint hier dein Profil.'}
        </p>
      )}
    </section>
  )
}

function DailyCard({ plan, onTrain }: { plan: DailyPlan; onTrain: InsightActions['onTrain'] }) {
  const progress = dayProgress(plan)
  const next = nextTask(plan)
  const review = plan.tasks.find((t) => t.kind === 'review')
  const extraReviews = review ? plan.reviewsDue - (review.target - review.done) : 0
  const date = new Date(`${plan.date}T12:00:00`)
  const left = progress.target - progress.done

  return (
    <article className={next ? 'daily-card' : 'daily-card day-done'}>
      <DayRing plan={plan} />
      <div className="daily-body">
        <p className="daily-date">{dayFormat.format(date)}</p>
        <h2>{next ? 'Dein Training heute' : 'Tagesziel geschafft!'}</h2>
        <p className="daily-status">
          {next
            ? `Noch ${left} ${left === 1 ? 'Puzzle' : 'Puzzles'} – etwa ${Math.max(1, Math.round(left * 1.5))} Minuten.`
            : 'Alle Aufgaben erledigt. Wer mag, macht einfach weiter.'}
        </p>
        <ol className="daily-tasks">
          {plan.tasks.map((task, i) => (
            <TaskRow key={i} task={task} onTrain={onTrain} />
          ))}
        </ol>
        <div className="daily-foot">
          {next && (
            <button className="daily-go" onClick={() => onTrain(taskStart(next))}>
              {progress.done === 0 ? 'Loslegen' : 'Weitermachen'}: {taskText(next).title}
            </button>
          )}
          {extraReviews > 0 && (
            <p className="daily-note">
              + {extraReviews} weitere eigene Stellungen sind fällig (Puzzles → „Eigene Fehler“).
            </p>
          )}
        </div>
      </div>
    </article>
  )
}

/** One arc per task (length = its share of the day), filled as far as it is done. */
function DayRing({ plan }: { plan: DailyPlan }) {
  const progress = dayProgress(plan)
  const r = 64
  const C = 2 * Math.PI * r
  const gap = plan.tasks.length > 1 ? 10 : 0
  // Arc i starts after the full length (incl. gap) of all tasks before it.
  const lengths = plan.tasks.map((task) => (task.target / Math.max(1, progress.target)) * C)
  const arcs = plan.tasks.map((task, i) => {
    const len = lengths[i]
    const start = lengths.slice(0, i).reduce((a, b) => a + b, 0)
    const filled = (Math.min(task.done, task.target) / Math.max(1, task.target)) * (len - gap)
    return { task, start, len: len - gap, filled }
  })
  return (
    <div className="day-ring">
      <svg
        viewBox="0 0 160 160"
        role="img"
        aria-label={`${progress.done} von ${progress.target} Puzzles erledigt`}
      >
        <g transform="rotate(-90 80 80)">
          {arcs.map(({ task, start, len, filled }, i) => (
            <g key={i}>
              <circle
                cx="80"
                cy="80"
                r={r}
                className="ring-track"
                strokeDasharray={`${len} ${C}`}
                strokeDashoffset={-start}
              />
              {filled > 0 && (
                <circle
                  cx="80"
                  cy="80"
                  r={r}
                  className="ring-fill"
                  style={{ stroke: TASK_COLOR[task.kind] }}
                  strokeDasharray={`${filled} ${C}`}
                  strokeDashoffset={-start}
                />
              )}
            </g>
          ))}
        </g>
      </svg>
      <div className="day-ring-center">
        {progress.share >= 1 ? (
          <strong className="day-ring-check">✓</strong>
        ) : (
          <>
            <strong>{progress.done}</strong>
            <span>von {progress.target}</span>
          </>
        )}
        <small>{Math.round(progress.share * 100)} %</small>
      </div>
    </div>
  )
}

function TaskRow({ task, onTrain }: { task: DailyTask; onTrain: InsightActions['onTrain'] }) {
  const { title, why } = taskText(task)
  const done = taskDone(task)
  const share = task.target === 0 ? 1 : Math.min(task.done, task.target) / task.target
  return (
    <li
      className={done ? 'daily-task task-done' : 'daily-task'}
      style={{ '--task': TASK_COLOR[task.kind] } as React.CSSProperties}
    >
      <span className="task-check" aria-hidden>
        {done ? '✓' : ''}
      </span>
      <div className="task-main">
        <div className="task-line">
          <strong>{title}</strong>
          <span className="task-count">
            {Math.min(task.done, task.target)}/{task.target}
          </span>
        </div>
        <span className="task-why">{why}</span>
        <span className="task-bar" aria-hidden>
          <span style={{ width: `${share * 100}%` }} />
        </span>
      </div>
      <button className="task-start" onClick={() => onTrain(taskStart(task))}>
        {done ? 'Mehr' : 'Starten'}
      </button>
    </li>
  )
}
