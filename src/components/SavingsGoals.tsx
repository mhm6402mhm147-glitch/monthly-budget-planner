import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { challengeSaved, challengeTarget, savingsTotal } from '../utils/calculations'
import { safeMoney } from '../utils/validation'

export default function SavingsGoals() {
  const { state, dispatch } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const { saved, target } = savingsTotal(state.goals)
  const challengeTotal = challengeTarget(state.challengeWeeks)
  const challengeDone = challengeSaved(state.challengeWeeks)

  return (
    <div>
      <h2 className="page-title">{t(lang, 'savingsGoals')}</h2>
      <div className="kpi-grid">
        <div className="kpi"><div className="label">{t(lang, 'saved')}</div><div className="value">{formatMoney(saved, currency)}</div></div>
        <div className="kpi"><div className="label">{t(lang, 'target')}</div><div className="value">{formatMoney(target, currency)}</div></div>
        <div className="kpi gold"><div className="label">{t(lang, 'challenge')}</div><div className="value">{formatMoney(challengeDone, currency)} / {formatMoney(challengeTotal, currency)}</div></div>
      </div>
      {state.goals.map((g) => {
        // Floored at 0: a negative saved amount used to give a negative bar width.
        const pct = g.target > 0 ? Math.min(100, Math.max(0, (g.saved / g.target) * 100)) : 0
        return (
          <div className="card" key={g.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{g.name}</strong>
              <span>{formatMoney(g.saved, currency)} / {formatMoney(g.target, currency)}</span>
            </div>
            <div className="progress" style={{ marginTop: 8 }}><div className="teal" style={{ width: `${pct}%` }} /></div>
            <p className="muted">{t(lang, 'progress')}: {pct.toFixed(1)}%</p>
            <label>{t(lang, 'saved')}
              <input
                type="number" min="0" step="0.01" value={g.saved}
                onChange={(e) => dispatch({ type: 'UPDATE_GOAL', goal: { ...g, saved: safeMoney(Number(e.target.value)) } })}
              />
            </label>
          </div>
        )
      })}
      <div className="card">
        <h3>{t(lang, 'challenge')} — {t(lang, 'total')} {formatMoney(challengeTotal, currency)}</h3>
        <p className="muted">{t(lang, 'week')} 1 {t(lang, 'saved')} $1, {t(lang, 'week')} 2 $2, … {t(lang, 'week')} 52 $52. {t(lang, 'saved')}: {formatMoney(challengeDone, currency)}</p>
        <div className="challenge-grid">
          {state.challengeWeeks.map((w) => (
            <button
              key={w.week}
              className={w.done ? 'done' : ''}
              onClick={() => dispatch({ type: 'TOGGLE_CHALLENGE_WEEK', week: w.week })}
              title={`${t(lang, 'week')} ${w.week}: ${formatMoney(safeMoney(w.amount), currency)}`}
            >
              {w.week} · ${safeMoney(w.amount)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
