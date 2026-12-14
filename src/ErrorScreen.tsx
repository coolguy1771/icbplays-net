import { EvaEmergencyHex } from '@/components/evangelion/emergency-hex'

/** Full-screen error plate shared by the 404 page and the runtime error boundary. */
export function ErrorScreen({
  code,
  title,
  jp,
  message,
  action = { label: 'RETURN TO BASE', href: '/' },
}: {
  code: string
  title: string
  jp: string
  message: string
  action?: { label: string; href?: string; onClick?: () => void }
}) {
  return (
    <main className="error-screen">
      <div className="error-hazard" aria-hidden="true" />
      <div className="error-body">
        <EvaEmergencyHex word="EMERGENCY" size={220} decorative />
        <div className="error-text">
          <p className="error-code">{code}</p>
          <h1>
            {title}
            <span lang="ja">{jp}</span>
          </h1>
          <p className="error-msg">{message}</p>
          {action.onClick ? (
            <button type="button" className="eu-btn" data-variant="emergency" onClick={action.onClick}>
              {action.label}
            </button>
          ) : (
            <a className="eu-btn" data-variant="emergency" href={action.href ?? '/'}>
              {action.label}
            </a>
          )}
        </div>
      </div>
      <div className="error-hazard" aria-hidden="true" />
    </main>
  )
}
