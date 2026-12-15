import { CHANGELOG, VERSION } from '../version'

const SEEN_KEY = 'airline-game-seen-version'

/** True once per device after an update, so the start menu can show what is new. */
export function hasUnseenUpdate(): boolean {
  const seen = localStorage.getItem(SEEN_KEY)
  return seen !== null && seen !== VERSION
}

export function markVersionSeen() {
  localStorage.setItem(SEEN_KEY, VERSION)
}

/** The patch notes of every version, newest first, in a dialog over the page. */
export function PatchNotes({ lang, t, onClose }: { lang: 'nl' | 'en'; t: (k: string, v?: Record<string, string | number>) => string; onClose: () => void }) {
  return (
    <div className="patch-overlay" onClick={onClose}>
      <div className="card patch-notes" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t('patch.title')}>
        <div className="row spread">
          <h3>{t('patch.title')}</h3>
          <button onClick={onClose}>✕</button>
        </div>
        {CHANGELOG.map((c) => (
          <section key={c.version}>
            <h4>
              {t('patch.version', { v: c.version })} <span className="muted small">{new Date(c.date).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </h4>
            {c[lang].map((g) => (
              <div key={g.title}>
                <b>{g.title}</b>
                <ul>
                  {g.items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
