/** Up to three stars; unearned ones stay as outlines. */
export function Stars({ count, size = 18 }: { count: number; size?: number }) {
  return (
    <span className="league-stars" role="img" aria-label={`${count} von 3 Sternen`}>
      {[1, 2, 3].map((i) => (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} data-on={i <= count}>
          <path d="M12 2.2l3 6.4 7 .9-5.1 4.8 1.3 7L12 17.9l-6.2 3.4 1.3-7L2 9.5l7-.9z" />
        </svg>
      ))}
    </span>
  )
}
