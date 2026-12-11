import type { DailyPlan, DailyTask } from '../api/schema.gen.ts'
import { ProfileInsights, type InsightActions } from '../profile/ProfileInsights.tsx'
import { useMe } from '../games/useMe.ts'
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
  const daily = useDaily()
  const { name: username } = useMe()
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
/**
 * One ring per task, nested like activity rings: each starts at 12 o'clock
 * and fills only with its own task, so nothing moves when another task
 * gets done. The outer ring is the first task in the list.
 */
function DayRing({ plan }: { plan: DailyPlan }) {
  const progress = dayProgress(plan)
  const width = 11
  const step = width + 3
  const rings = plan.tasks.map((task, i) => {
    const r = 72 - i * step
    const C = 2 * Math.PI * r
    const share = Math.min(task.done, task.target) / Math.max(1, task.target)
    return { task, r, C, filled: share * C }
  })
  return (
    <div className="day-ring">
      <svg
        viewBox="0 0 160 160"
        role="img"
        aria-label={`${progress.done} von ${progress.target} Puzzles erledigt`}
      >
        <g transform="rotate(-90 80 80)">
          {rings.map(({ task, r, C, filled }) => (
            <g key={task.kind} style={{ '--task': TASK_COLOR[task.kind] } as React.CSSProperties}>
              <circle cx="80" cy="80" r={r} className="ring-track" />
              {filled > 0 && (
                <circle
                  cx="80"
                  cy="80"
                  r={r}
                  className="ring-fill"
                  strokeDasharray={`${filled} ${C}`}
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
