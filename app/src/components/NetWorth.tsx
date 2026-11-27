import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { debtRemainingTotal, netWorthTotal } from '../utils/calculations'
import { safeMoney } from '../utils/validation'

export default function NetWorth() {
  const { state } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const netWorth = netWorthTotal(state.assets) - debtRemainingTotal(state.debts)
  const assets = state.assets.filter((a) => a.kind === 'Asset')
  // safeMoney per row: a raw reduce NaN-poisoned the assets total on
  // one hostile row (the same class of bug as the bills/grocery totals).
  const assetTotal = assets.reduce((s, a) => s + safeMoney(a.amount), 0)
  const debtTotal = debtRemainingTotal(state.debts)

  return (
    <div>
      <h2 className="page-title">{t(lang, 'netWorth')}</h2>
      <div className="kpi-grid">
        <div className="kpi"><div className="label">{t(lang, 'assets')}</div><div className="value">{formatMoney(assetTotal, currency)}</div></div>
        <div className="kpi"><div className="label">{t(lang, 'liabilities')}</div><div className="value">{formatMoney(debtTotal, currency)}</div></div>
        <div className="kpi gold"><div className="label">{t(lang, 'netWorth')}</div><div className="value">{formatMoney(netWorth, currency)}</div></div>
      </div>
      <div className="card">
        <h3>{t(lang, 'assets')}</h3>
        <div className="table-scroll"><table>
          <tbody>
            {assets.map((a) => (
              <tr key={a.id}><td>{a.name}</td><td>{formatMoney(a.amount, currency)}</td></tr>
            ))}
          </tbody>
        </table></div>
      </div>
      <div className="card">
        <h3>{t(lang, 'liabilities')}</h3>
        <div className="table-scroll"><table>
          <tbody>
            {state.debts.map((d) => (
              <tr key={d.id}><td>{d.name}</td><td>{formatMoney(d.remaining, currency)}</td></tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}
