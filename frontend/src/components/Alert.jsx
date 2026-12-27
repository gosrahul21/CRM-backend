export function Alert({ type = 'error', children, onDismiss }) {
  if (!children) return null
  const role = type === 'error' ? 'alert' : 'status'
  return (
    <div className={`alert alert-${type}`} role={role}>
      <span>{children}</span>
      {onDismiss && (
        <button type="button" className="alert-close" aria-label="Dismiss message" onClick={onDismiss}>
          ×
        </button>
      )}
    </div>
  )
}
