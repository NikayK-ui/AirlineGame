/** Star rating as ★★★½☆, with the number for screen readers. */
export function Stars({ value, title }: { value: number | undefined; title?: string }) {
  if (value === undefined) return <span className="stars muted" title={title}>–</span>
  const full = Math.floor(value)
  const half = value % 1 >= 0.5
  return (
    <span className="stars" title={title ?? String(value)} aria-label={String(value)}>
      {'★'.repeat(full)}
      {half ? '½' : ''}
      <span className="stars-empty">{'★'.repeat(5 - full - (half ? 1 : 0))}</span>
    </span>
  )
}
