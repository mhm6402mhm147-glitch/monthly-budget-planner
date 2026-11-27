import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { useStore } from './state/store'
import { RTL_LANGS, t } from './i18n/translations'
import { themeColorFor } from './data/colorSchemes'
import { useCurrency } from './hooks/useCurrency'
import { inMonth, netAmount, totalExpenses, totalIncome } from './utils/calculations'
import Dashboard from './components/Dashboard'
import Transactions from './components/Transactions'
import CategoryBudgets from './components/CategoryBudgets'
import BillsTracker from './components/BillsTracker'
import PaycheckPlanner from './components/PaycheckPlanner'
import Subscriptions from './components/Subscriptions'
import DebtPayoff from './components/DebtPayoff'
import SavingsGoals from './components/SavingsGoals'
import NetWorth from './components/NetWorth'
import MealGrocery from './components/MealGrocery'
import Analytics from './components/Analytics'
import Settings from './components/Settings'
import History from './components/History'
import Forecast from './components/Forecast'

export type Page =
  | 'dashboard' | 'transactions' | 'budgets' | 'bills' | 'paycheck'
  | 'subscriptions' | 'debt' | 'savings' | 'networth' | 'meal' | 'analytics' | 'settings' | 'remaining'
  | 'history' | 'forecast'

const MORE_PAGES: Page[] = ['budgets', 'bills', 'paycheck', 'subscriptions', 'debt', 'savings', 'networth', 'meal', 'analytics', 'history', 'forecast']

const FOOTER_PAGES: { page: Page; icon: string }[] = [
  { page: 'dashboard', icon: '🏠' },
  { page: 'transactions', icon: '💳' },
  { page: 'settings', icon: '⚙️' },
  { page: 'remaining', icon: '💰' },
]

function pageLabel(lang: Parameters<typeof t>[0], page: Page): string {
  switch (page) {
    case 'dashboard': return t(lang, 'dashboard')
    case 'transactions': return t(lang, 'transactions')
    case 'budgets': return t(lang, 'categoryBudgets')
    case 'bills': return t(lang, 'billsTracker')
    case 'paycheck': return t(lang, 'paycheckPlanner')
    case 'subscriptions': return t(lang, 'subscriptions')
    case 'debt': return t(lang, 'debtPayoff')
    case 'savings': return t(lang, 'savingsGoals')
    case 'networth': return t(lang, 'netWorth')
    case 'meal': return t(lang, 'mealGrocery')
    case 'analytics': return t(lang, 'analytics')
    case 'settings': return t(lang, 'settings')
    case 'remaining': return t(lang, 'remainingBudget')
    case 'history': return t(lang, 'history')
    case 'forecast': return t(lang, 'forecast')
  }
}

export default function App() {
  const { state, dispatch, lastDeleted, undoDelete, profiles, activeProfileId } = useStore()
  const lang = state.settings.language
  const activeProfile = profiles.find((p) => p.id === activeProfileId)
  const [page, setPage] = useState<Page>('dashboard')
  const [menuOpen, setMenuOpen] = useState(false)

  // Close the "More sections" menu with Escape (mobile bottom sheet too).
  useEffect(() => {
    if (!menuOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  const monthTx = inMonth(state.transactions, state.month)
  const remaining = netAmount(monthTx)
  const { format: fmt } = useCurrency()

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = RTL_LANGS.has(lang) ? 'rtl' : 'ltr'
  }, [lang])

  // Colour scheme: styles.css overrides the --teal/--gold/--bg/...
  // variables per data-color-scheme value, so the whole app recolours.
  // 'system' follows the phone's own light/dark setting, live: when
  // the system theme changes, prefers-color-scheme fires and the app
  // recolours without a reload (dark system -> the Dark scheme,
  // light system -> Teal & Gold).
  const scheme = state.settings.colorScheme ?? 'teal-gold'
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  const effectiveScheme = scheme === 'system' ? (systemDark ? 'dark' : 'teal-gold') : scheme
  useEffect(() => {
    document.documentElement.dataset.colorScheme = effectiveScheme
    // Native form controls / scrollbars follow the active scheme.
    document.documentElement.style.colorScheme = effectiveScheme === 'dark' ? 'dark' : 'light'
    // Status bar / browser chrome colour follows the active theme
    // (theme-color meta; the Capacitor shell's static bar colour is
    // capacitor.config.ts backgroundColor — see STATUS.md).
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', themeColorFor(scheme, systemDark))
  }, [effectiveScheme, scheme, systemDark])

  // Font: 'system' uses the phone's own font (system-ui stack in
  // styles.css); 'noto-sans' keeps the bundled offline Noto Sans.
  const font = state.settings.font ?? 'system'
  useEffect(() => {
    document.documentElement.dataset.font = font
  }, [font])

  // Direct Capacitor connection: record which platform the app is
  // actually running on ('android' inside the APK, 'web' in a
  // browser). CSS/hooks can key off data-platform for native-only
  // behaviour; the value is also how the app knows it is in the
  // mobile system rather than a plain web page.
  useEffect(() => {
    document.documentElement.dataset.platform = Capacitor.getPlatform()
  }, [])

  // Keyboard undo: Ctrl/Cmd+Z restores the deleted transaction, but
  // never hijacks typing inside a form field.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!lastDeleted) return
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      e.preventDefault()
      undoDelete()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lastDeleted, undoDelete])

  function go(p: Page) {
    setPage(p)
    setMenuOpen(false)
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-title">
          <h1>{t(lang, 'appTitle')}</h1>
          <p className="tagline">{t(lang, 'tagline')}</p>
        </div>
        <div className="spacer" />
        <label className="month-picker">
          {t(lang, 'budgetMonth')}{' '}
          <input
            type="month"
            value={state.month}
            onChange={(e) => dispatch({ type: 'SET_MONTH', month: e.target.value })}
            aria-label={t(lang, 'budgetMonth')}
          />
        </label>
        <button
          className="profile-chip"
          onClick={() => go('settings')}
          title={t(lang, 'profiles')}
          aria-label={t(lang, 'profiles')}
        >
          👤 {activeProfile?.name ?? ''}
        </button>
        <div className="dropdown">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-controls="more-menu"
          >
            ☰ {t(lang, 'moreSections')} ▾
          </button>
          {menuOpen && (
            <>
              <button
                className="dropdown-backdrop"
                aria-label={t(lang, 'cancel')}
                onClick={() => setMenuOpen(false)}
              />
              <div className="dropdown-menu" id="more-menu" role="menu">
                {MORE_PAGES.map((p) => (
                  <button key={p} role="menuitem" onClick={() => go(p)}>{pageLabel(lang, p)}</button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>

      <main>
        {page === 'dashboard' && <Dashboard />}
        {page === 'transactions' && <Transactions />}
        {page === 'budgets' && <CategoryBudgets />}
        {page === 'bills' && <BillsTracker />}
        {page === 'paycheck' && <PaycheckPlanner />}
        {page === 'subscriptions' && <Subscriptions />}
        {page === 'debt' && <DebtPayoff />}
        {page === 'savings' && <SavingsGoals />}
        {page === 'networth' && <NetWorth />}
        {page === 'meal' && <MealGrocery />}
        {page === 'analytics' && <Analytics />}
        {page === 'settings' && <Settings />}
        {page === 'history' && <History />}
        {page === 'forecast' && <Forecast />}
        {page === 'remaining' && (
          <div>
            <h2 className="page-title">{t(lang, 'remainingBudget')}</h2>
            <div className="kpi-grid">
              <div className="kpi gold">
                <div className="label">{t(lang, 'remainingBudget')}</div>
                <div className="value">{fmt(remaining)}</div>
              </div>
            </div>
            <div className="card">
              <p>{t(lang, 'income')}: {fmt(totalIncome(monthTx))}</p>
              <p>{t(lang, 'expenses')}: {fmt(totalExpenses(monthTx))}</p>
              <p><strong>{t(lang, 'net')}: {fmt(remaining)}</strong></p>
            </div>
          </div>
        )}
      </main>

      {lastDeleted && (
        <div className="toast" role="status">
          <span>{t(lang, 'transactionDeleted')}: {lastDeleted.tx.name}</span>
          <button className="primary" onClick={undoDelete}>{t(lang, 'undo')}</button>
        </div>
      )}

      <footer className="footer" aria-label={t(lang, 'moreSections')}>
        {FOOTER_PAGES.map(({ page: p, icon }) => (
          <button key={p} className={page === p ? 'active' : ''} aria-current={page === p ? 'page' : undefined} onClick={() => go(p)}>
            <span className="icon">{icon}</span>
            <span>{pageLabel(lang, p)}</span>
            {p === 'remaining' && <span className="amount">{fmt(remaining)}</span>}
          </button>
        ))}
      </footer>
    </div>
  )
}
