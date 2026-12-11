/** Small rating curve; the last point is marked. */
export function Sparkline({ values }: { values: readonly number[] }) {
  if (values.length < 2) return <div className="sparkline sparkline-empty" />
  const W = 200
  const H = 56
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * W,
    H - 4 - ((v - min) / span) * (H - 8),
  ])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lx, ly] = pts.at(-1)!
  return (
    <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <path className="spark-area" d={`${line} L${W},${H} L0,${H} Z`} />
      <path className="spark-line" d={line} />
      <circle className="spark-dot" cx={lx} cy={ly} r="3.5" />
    </svg>
  )
}
