import type { Language } from '../types'

export const LANGS: { code: Language; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'nl', label: 'Dutch', native: 'Nederlands' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
]

export const RTL_LANGS = new Set<Language>(['ar', 'ur'])

export type TKey =
  | 'appTitle' | 'tagline' | 'dashboard' | 'transactions' | 'categoryBudgets'
  | 'billsTracker' | 'paycheckPlanner' | 'subscriptions' | 'debtPayoff'
  | 'savingsGoals' | 'netWorth' | 'mealGrocery' | 'settings' | 'remainingBudget'
  | 'moreSections' | 'income' | 'expenses' | 'net' | 'savingsRate' | 'addTransaction'
  | 'editTransaction' | 'delete' | 'save' | 'cancel' | 'search' | 'searchPlaceholder'
  | 'all' | 'type' | 'category' | 'amount' | 'date' | 'description' | 'name'
  | 'paid' | 'unpaid' | 'overdue' | 'upcoming' | 'due' | 'monthly' | 'yearly'
  | 'remaining' | 'target' | 'saved' | 'progress' | 'resetDemo' | 'clearAll'
  | 'language' | 'billAlertWindow' | 'days' | 'confirmReset' | 'confirmClear'
  | 'add' | 'edit' | 'close' | 'total' | 'perMonth' | 'perYear' | 'week'
  | 'challenge' | 'assets' | 'liabilities' | 'planned' | 'spent' | 'left'
  | 'addBill' | 'addSubscription' | 'addGoal' | 'update' | 'groceries' | 'meals'
  | 'day' | 'slot' | 'qty' | 'bought' | 'markPaid' | 'markUnpaid' | 'cancelSaving' | 'cancelAllSaving'
  | 'cashFlow' | 'spendingByCategory' | 'noTransactions' | 'selectCategory' | 'currency'
  | 'liveRates' | 'offlineRates' | 'refresh' | 'analytics' | 'dailyBurnRate'
  | 'monthOverMonth' | 'topCategory' | 'averageDailySpend' | 'projectedMonthEnd'
  | 'exportCsv' | 'paymentMethod' | 'budgetMonth' | 'displayCurrency'
  | 'enterValidAmount' | 'completeRequiredFields' | 'amountsSavedUsd'
  | 'rateSource' | 'lastUpdate' | 'fixedFallbackRate' | 'fetchingRates'
  | 'noEntriesYet' | 'recordExpenseToSee' | 'paycheckForecastNote'
  | 'undo' | 'transactionDeleted' | 'recurring' | 'addRecurring'
  | 'startMonth' | 'endMonth' | 'occurrences' | 'unlimited' | 'dayOfMonth'
  | 'backup' | 'exportBackup' | 'importBackup' | 'backupInvalid'
  | 'backupImported' | 'backupExported' | 'noRecurring' | 'recurringNote'
  | 'backupNote' | 'history' | 'currentYearDetailed' | 'previousYearTotals'
  | 'totalsOnlyNote' | 'selectMonth' | 'monthlyTotals' | 'forecast'
  | 'forecastMethod' | 'projectedIncrement' | 'yearEndTotal' | 'vsLastYear'
  | 'cpiSource' | 'ownTrendSource' | 'yoyExpense' | 'projectedIncome'
  | 'projectedExpenses' | 'projectedNet' | 'recentAverage'
  | 'searchCurrencies' | 'noCurrencyMatch' | 'rateUnavailableUsd' | 'colorScheme'

type Dict = Record<TKey, string>

const en: Dict = {
  appTitle: 'Monthly Budget Planner', tagline: 'Plan every dollar, every month.',
  dashboard: 'Dashboard', transactions: 'Transactions', categoryBudgets: 'Category Budgets',
  billsTracker: 'Bills Tracker', paycheckPlanner: 'Paycheck Planner', subscriptions: 'Subscriptions',
  debtPayoff: 'Debt Payoff', savingsGoals: 'Savings Goals', netWorth: 'Net Worth',
  mealGrocery: 'Meal & Grocery', settings: 'Settings', remainingBudget: 'Remaining Budget',
  moreSections: 'More sections', income: 'Income', expenses: 'Expenses', net: 'Net',
  savingsRate: 'Savings Rate', addTransaction: 'Add Transaction', editTransaction: 'Edit Transaction',
  delete: 'Delete', save: 'Save', cancel: 'Cancel', search: 'Search',
  searchPlaceholder: 'Search transactions…', all: 'All', type: 'Type', category: 'Category',
  amount: 'Amount', date: 'Date', description: 'Description', name: 'Name',
  paid: 'Paid', unpaid: 'Unpaid', overdue: 'Overdue', upcoming: 'Upcoming', due: 'Due',
  monthly: 'Monthly', yearly: 'Yearly', remaining: 'Remaining', target: 'Target',
  saved: 'Saved', progress: 'Progress', resetDemo: 'Reset Demo Data', clearAll: 'Clear All Data',
  language: 'Language', billAlertWindow: 'Bill alert window', days: 'days',
  confirmReset: 'Restore the demo month? Your changes will be replaced.',
  confirmClear: 'Delete all transactions, bills and subscriptions? This cannot be undone.',
  add: 'Add', edit: 'Edit', close: 'Close', total: 'Total', perMonth: 'per month',
  perYear: 'per year', week: 'Week', challenge: '52-Week Challenge', assets: 'Assets',
  liabilities: 'Liabilities', planned: 'Planned', spent: 'Spent', left: 'Left',
  addBill: 'Add Bill', addSubscription: 'Add Subscription', addGoal: 'Add Goal',
  update: 'Update', groceries: 'Groceries', meals: 'Meals', day: 'Day', slot: 'Meal',
  qty: 'Qty', bought: 'Bought', markPaid: 'Mark paid', markUnpaid: 'Mark unpaid',
  cancelSaving: 'Cancel and save', cancelAllSaving: 'Cancelling all subscriptions would save', cashFlow: 'Cash Flow', spendingByCategory: 'Spending by Category',
  noTransactions: 'No transactions yet.', selectCategory: 'Select a category', currency: 'Currency',  liveRates: 'Live rates updated', offlineRates: 'Offline — showing last / fixed rates', refresh: 'Refresh', analytics: 'Analytics', dailyBurnRate: 'Daily burn rate', monthOverMonth: 'Month over month', topCategory: 'Top category', averageDailySpend: 'Average daily spend', projectedMonthEnd: 'Projected month-end spend', exportCsv: 'Export CSV', paymentMethod: 'Payment method', budgetMonth: 'Budget month', displayCurrency: 'Display currency', searchCurrencies: 'Search currencies', noCurrencyMatch: 'No currency matches that search.', rateUnavailableUsd: 'No live rate for this currency yet — amounts are shown in USD.', colorScheme: 'Colour scheme', enterValidAmount: 'Enter a valid amount.', completeRequiredFields: 'Complete the required fields.', amountsSavedUsd: 'Amounts are saved in USD. Currency changes affect display and entry only.', rateSource: 'Rate source', lastUpdate: 'Last update', fixedFallbackRate: 'Fixed fallback rate', fetchingRates: 'Fetching live rates…', noEntriesYet: 'No entries yet.', recordExpenseToSee: 'Record an expense to see the category breakdown.', paycheckForecastNote: 'Paycheck plans are forecasts. Record actual income in Transactions.', undo: 'Undo', transactionDeleted: 'Transaction deleted', recurring: 'Recurring', addRecurring: 'Add recurring transaction', startMonth: 'Start month', endMonth: 'End month', occurrences: 'Occurrences', unlimited: 'No end', dayOfMonth: 'Day of month', backup: 'Backup & restore', exportBackup: 'Export backup (JSON)', importBackup: 'Import backup (JSON)', backupInvalid: 'This backup file is not valid. Your data was not changed.', backupImported: 'Backup restored successfully.', backupExported: 'Backup downloaded.', noRecurring: 'No recurring transactions yet.', recurringNote: 'Recurring transactions are added automatically each month.', backupNote: 'Export downloads a JSON file with all your data — transactions, recurring rules, settings and currency. Import replaces your current data, so export first if you want to keep it.', cpiSource: 'US consumer-price inflation (World Bank)', currentYearDetailed: 'This year — detailed', forecast: 'Forecast', forecastMethod: 'Forecast = your average monthly income and spending over the last 3 months, raised by the projected increment. The increment starts from the latest US consumer-price inflation and is moved halfway toward your own spending trend.', history: 'History', monthlyTotals: 'Monthly totals', ownTrendSource: 'Your own spending trend (offline fallback)', previousYearTotals: 'Last year — totals only', projectedExpenses: 'Projected expenses', projectedIncome: 'Projected income', projectedIncrement: 'Projected increment', projectedNet: 'Projected net', recentAverage: 'Recent 3-month average', selectMonth: 'Month', totalsOnlyNote: 'Only monthly totals are kept for last year — individual transactions are not stored.', vsLastYear: 'vs same month last year', yearEndTotal: 'Projected year-end total', yoyExpense: 'Your spending change vs last year'
}

const fr: Dict = {
  appTitle: 'Planificateur de Budget Mensuel', tagline: 'Planifiez chaque euro, chaque mois.',
  dashboard: 'Tableau de bord', transactions: 'Transactions', categoryBudgets: 'Budgets par catégorie',
  billsTracker: 'Suivi des factures', paycheckPlanner: 'Planificateur de paie', subscriptions: 'Abonnements',
  debtPayoff: 'Remboursement des dettes', savingsGoals: 'Objectifs d’épargne', netWorth: 'Valeur nette',
  mealGrocery: 'Repas et courses', settings: 'Réglages', remainingBudget: 'Budget restant',
  moreSections: 'Plus de sections', income: 'Revenus', expenses: 'Dépenses', net: 'Net',
  savingsRate: 'Taux d’épargne', addTransaction: 'Ajouter une transaction', editTransaction: 'Modifier la transaction',
  delete: 'Supprimer', save: 'Enregistrer', cancel: 'Annuler', search: 'Rechercher',
  searchPlaceholder: 'Rechercher des transactions…', all: 'Tout', type: 'Type', category: 'Catégorie',
  amount: 'Montant', date: 'Date', description: 'Description', name: 'Nom',
  paid: 'Payé', unpaid: 'Impayé', overdue: 'En retard', upcoming: 'À venir', due: 'Échéance',
  monthly: 'Mensuel', yearly: 'Annuel', remaining: 'Restant', target: 'Objectif',
  saved: 'Épargné', progress: 'Progrès', resetDemo: 'Réinitialiser les données de démo', clearAll: 'Tout effacer',
  language: 'Langue', billAlertWindow: 'Fenêtre d’alerte de facture', days: 'jours',
  confirmReset: 'Restaurer le mois de démo ? Vos modifications seront remplacées.',
  confirmClear: 'Supprimer toutes les transactions, factures et abonnements ? Cette action est irréversible.',
  add: 'Ajouter', edit: 'Modifier', close: 'Fermer', total: 'Total', perMonth: 'par mois',
  perYear: 'par an', week: 'Semaine', challenge: 'Défi 52 semaines', assets: 'Actifs',
  liabilities: 'Passifs', planned: 'Prévu', spent: 'Dépensé', left: 'Restant',
  addBill: 'Ajouter une facture', addSubscription: 'Ajouter un abonnement', addGoal: 'Ajouter un objectif',
  update: 'Mettre à jour', groceries: 'Courses', meals: 'Repas', day: 'Jour', slot: 'Repas',
  qty: 'Qté', bought: 'Acheté', markPaid: 'Marquer payé', markUnpaid: 'Marquer impayé',
  cancelSaving: 'Annuler et économiser', cancelAllSaving: 'Annuler tous les abonnements permettrait d\'économiser', cashFlow: 'Flux de trésorerie', spendingByCategory: 'Dépenses par catégorie',
  noTransactions: 'Aucune transaction pour le moment.', selectCategory: 'Choisir une catégorie', currency: 'Devise',  liveRates: 'Taux en direct mis à jour', offlineRates: 'Hors ligne — derniers taux / taux fixes affichés', refresh: 'Actualiser', analytics: 'Analyses', dailyBurnRate: 'Dépense quotidienne', monthOverMonth: 'Mois par mois', topCategory: 'Catégorie principale', averageDailySpend: 'Dépense quotidienne moyenne', projectedMonthEnd: 'Dépense prévue en fin de mois', exportCsv: 'Exporter CSV', paymentMethod: 'Mode de paiement', budgetMonth: 'Mois du budget', displayCurrency: 'Devise d’affichage', searchCurrencies: 'Rechercher une devise', noCurrencyMatch: 'Aucune devise ne correspond à cette recherche.', rateUnavailableUsd: 'Aucun taux en direct pour cette devise pour le moment — les montants sont affichés en USD.', colorScheme: 'Thème de couleur', enterValidAmount: 'Saisissez un montant valide.', completeRequiredFields: 'Remplissez les champs obligatoires.', amountsSavedUsd: 'Les montants sont enregistrés en USD. La devise choisie s’applique à l’affichage et à la saisie.', rateSource: 'Source des taux', lastUpdate: 'Dernière mise à jour', fixedFallbackRate: 'Taux fixe de secours', fetchingRates: 'Récupération des taux en direct…', noEntriesYet: 'Aucune entrée pour le moment.', recordExpenseToSee: 'Saisissez une dépense pour voir la répartition.', paycheckForecastNote: 'Les plans de paie sont des prévisions. Saisissez les revenus réels dans Transactions.', undo: 'Annuler', transactionDeleted: 'Transaction supprimée', recurring: 'Récurrentes', addRecurring: 'Ajouter une transaction récurrente', startMonth: 'Mois de début', endMonth: 'Mois de fin', occurrences: 'Occurrences', unlimited: 'Sans fin', dayOfMonth: 'Jour du mois', backup: 'Sauvegarde et restauration', exportBackup: 'Exporter la sauvegarde (JSON)', importBackup: 'Importer une sauvegarde (JSON)', backupInvalid: 'Ce fichier de sauvegarde n’est pas valide. Vos données n’ont pas été modifiées.', backupImported: 'Sauvegarde restaurée.', backupExported: 'Sauvegarde téléchargée.', noRecurring: 'Aucune transaction récurrente.', recurringNote: 'Les transactions récurrentes sont ajoutées automatiquement chaque mois.', backupNote: 'L’exportation télécharge un fichier JSON avec toutes vos données — transactions, règles récurrentes, réglages et devise. L’importation remplace vos données actuelles : exportez d’abord si vous voulez les garder.', cpiSource: 'Inflation des prix à la consommation aux É.-U. (Banque mondiale)', currentYearDetailed: 'Cette année — détaillé', forecast: 'Prévisions', forecastMethod: 'Prévision = vos revenus et dépenses mensuels moyens des 3 derniers mois, augmentés de la hausse prévue. La hausse part de la dernière inflation des prix à la consommation aux États-Unis, puis se rapproche à mi-chemin de votre propre tendance de dépenses.', history: 'Historique', monthlyTotals: 'Totaux mensuels', ownTrendSource: 'Votre propre tendance de dépenses (secours hors ligne)', previousYearTotals: 'L’année dernière — totaux uniquement', projectedExpenses: 'Dépenses prévues', projectedIncome: 'Revenus prévus', projectedIncrement: 'Hausse prévue', projectedNet: 'Net prévu', recentAverage: 'Moyenne des 3 derniers mois', selectMonth: 'Mois', totalsOnlyNote: 'Seuls les totaux mensuels sont conservés pour l’année dernière — pas les transactions.', vsLastYear: 'vs même mois l’an dernier', yearEndTotal: 'Total prévu en fin d’année', yoyExpense: 'Évolution de vos dépenses vs l’an dernier'
}

const es: Dict = {
  appTitle: 'Planificador de Presupuesto Mensual', tagline: 'Planifica cada dólar, cada mes.',
  dashboard: 'Panel', transactions: 'Transacciones', categoryBudgets: 'Presupuestos por categoría',
  billsTracker: 'Seguimiento de facturas', paycheckPlanner: 'Planificador de sueldo', subscriptions: 'Suscripciones',
  debtPayoff: 'Pago de deudas', savingsGoals: 'Metas de ahorro', netWorth: 'Patrimonio neto',
  mealGrocery: 'Comidas y compras', settings: 'Ajustes', remainingBudget: 'Presupuesto restante',
  moreSections: 'Más secciones', income: 'Ingresos', expenses: 'Gastos', net: 'Neto',
  savingsRate: 'Tasa de ahorro', addTransaction: 'Añadir transacción', editTransaction: 'Editar transacción',
  delete: 'Eliminar', save: 'Guardar', cancel: 'Cancelar', search: 'Buscar',
  searchPlaceholder: 'Buscar transacciones…', all: 'Todo', type: 'Tipo', category: 'Categoría',
  amount: 'Cantidad', date: 'Fecha', description: 'Descripción', name: 'Nombre',
  paid: 'Pagado', unpaid: 'Sin pagar', overdue: 'Vencido', upcoming: 'Próximo', due: 'Vence',
  monthly: 'Mensual', yearly: 'Anual', remaining: 'Restante', target: 'Meta',
  saved: 'Ahorrado', progress: 'Progreso', resetDemo: 'Restablecer datos de demostración', clearAll: 'Borrar todo',
  language: 'Idioma', billAlertWindow: 'Ventana de alerta de facturas', days: 'días',
  confirmReset: '¿Restaurar el mes de demostración? Se reemplazarán tus cambios.',
  confirmClear: '¿Eliminar todas las transacciones, facturas y suscripciones? No se puede deshacer.',
  add: 'Añadir', edit: 'Editar', close: 'Cerrar', total: 'Total', perMonth: 'al mes',
  perYear: 'al año', week: 'Semana', challenge: 'Reto de 52 semanas', assets: 'Activos',
  liabilities: 'Pasivos', planned: 'Planificado', spent: 'Gastado', left: 'Restante',
  addBill: 'Añadir factura', addSubscription: 'Añadir suscripción', addGoal: 'Añadir meta',
  update: 'Actualizar', groceries: 'Compras', meals: 'Comidas', day: 'Día', slot: 'Comida',
  qty: 'Cant.', bought: 'Comprado', markPaid: 'Marcar pagado', markUnpaid: 'Marcar sin pagar',
  cancelSaving: 'Cancelar y ahorrar', cancelAllSaving: 'Cancelar todas las suscripciones ahorraría', cashFlow: 'Flujo de caja', spendingByCategory: 'Gasto por categoría',
  noTransactions: 'Aún no hay transacciones.', selectCategory: 'Selecciona una categoría', currency: 'Moneda',  liveRates: 'Tipos en vivo actualizados', offlineRates: 'Sin conexión — se muestran los últimos tipos / tipos fijos', refresh: 'Actualizar', analytics: 'Análisis', dailyBurnRate: 'Gasto diario', monthOverMonth: 'Mes a mes', topCategory: 'Categoría principal', averageDailySpend: 'Gasto diario promedio', projectedMonthEnd: 'Gasto previsto a fin de mes', exportCsv: 'Exportar CSV', paymentMethod: 'Método de pago', budgetMonth: 'Mes del presupuesto', displayCurrency: 'Moneda de visualización', searchCurrencies: 'Buscar monedas', noCurrencyMatch: 'Ninguna moneda coincide con esa búsqueda.', rateUnavailableUsd: 'Aún no hay tipo en vivo para esta moneda — los importes se muestran en USD.', colorScheme: 'Esquema de color', enterValidAmount: 'Introduce un importe válido.', completeRequiredFields: 'Completa los campos obligatorios.', amountsSavedUsd: 'Los importes se guardan en USD. La moneda seleccionada se usa para mostrar e introducir importes.', rateSource: 'Fuente del tipo de cambio', lastUpdate: 'Última actualización', fixedFallbackRate: 'Tipo fijo de respaldo', fetchingRates: 'Consultando tipos de cambio en directo…', noEntriesYet: 'Todavía no hay registros.', recordExpenseToSee: 'Registra un gasto para ver el desglose.', paycheckForecastNote: 'Los planes son previsiones. Registra los ingresos reales en Transacciones.', undo: 'Deshacer', transactionDeleted: 'Transacción eliminada', recurring: 'Periódicas', addRecurring: 'Añadir transacción periódica', startMonth: 'Mes inicial', endMonth: 'Mes final', occurrences: 'Repeticiones', unlimited: 'Sin fin', dayOfMonth: 'Día del mes', backup: 'Copia de seguridad', exportBackup: 'Exportar copia (JSON)', importBackup: 'Importar copia (JSON)', backupInvalid: 'Este archivo no es válido. Tus datos no se han modificado.', backupImported: 'Copia restaurada.', backupExported: 'Copia descargada.', noRecurring: 'Aún no hay transacciones periódicas.', recurringNote: 'Las transacciones periódicas se añaden automáticamente cada mes.', backupNote: 'La exportación descarga un archivo JSON con todos tus datos: transacciones, reglas periódicas, ajustes y moneda. La importación reemplaza tus datos actuales, así que exporta primero si quieres conservarlos.', cpiSource: 'Inflación de precios al consumo de EE. UU. (Banco Mundial)', currentYearDetailed: 'Este año — detallado', forecast: 'Previsión', forecastMethod: 'La previsión es tu ingreso y gasto mensual medio de los últimos 3 meses, aumentado por el incremento previsto. El incremento parte de la última inflación de precios al consumo de EE. UU. y se acerca a mitad de camino hacia tu propia tendencia de gasto.', history: 'Historial', monthlyTotals: 'Totales mensuales', ownTrendSource: 'Tu propia tendencia de gasto (respaldo sin conexión)', previousYearTotals: 'El año pasado — solo totales', projectedExpenses: 'Gastos previstos', projectedIncome: 'Ingresos previstos', projectedIncrement: 'Incremento previsto', projectedNet: 'Neto previsto', recentAverage: 'Media de los últimos 3 meses', selectMonth: 'Mes', totalsOnlyNote: 'Del año pasado solo se guardan los totales mensuales, no las transacciones.', vsLastYear: 'vs mismo mes del año pasado', yearEndTotal: 'Total previsto a fin de año', yoyExpense: 'Cambio de tu gasto vs el año pasado'
}

const nl: Dict = {
  appTitle: 'Maandelijkse Budgetplanner', tagline: 'Plan elke euro, elke maand.',
  dashboard: 'Dashboard', transactions: 'Transacties', categoryBudgets: 'Budget per categorie',
  billsTracker: 'Rekeningen', paycheckPlanner: 'Salarisplanner', subscriptions: 'Abonnementen',
  debtPayoff: 'Schulden aflossen', savingsGoals: 'Spaardoelen', netWorth: 'Nettovermogen',
  mealGrocery: 'Maaltijden & boodschappen', settings: 'Instellingen', remainingBudget: 'Resterend budget',
  moreSections: 'Meer secties', income: 'Inkomsten', expenses: 'Uitgaven', net: 'Netto',
  savingsRate: 'Spaarpercentage', addTransaction: 'Transactie toevoegen', editTransaction: 'Transactie bewerken',
  delete: 'Verwijderen', save: 'Opslaan', cancel: 'Annuleren', search: 'Zoeken',
  searchPlaceholder: 'Transacties zoeken…', all: 'Alles', type: 'Type', category: 'Categorie',
  amount: 'Bedrag', date: 'Datum', description: 'Omschrijving', name: 'Naam',
  paid: 'Betaald', unpaid: 'Onbetaald', overdue: 'Te laat', upcoming: 'Binnenkort', due: 'Vervaldatum',
  monthly: 'Maandelijks', yearly: 'Jaarlijks', remaining: 'Resterend', target: 'Doel',
  saved: 'Gespaard', progress: 'Voortgang', resetDemo: 'Demogegevens herstellen', clearAll: 'Alles wissen',
  language: 'Taal', billAlertWindow: 'Waarschuwingsvenster voor rekeningen', days: 'dagen',
  confirmReset: 'Demomaand herstellen? Je wijzigingen worden vervangen.',
  confirmClear: 'Alle transacties, rekeningen en abonnementen verwijderen? Dit kan niet ongedaan worden gemaakt.',
  add: 'Toevoegen', edit: 'Bewerken', close: 'Sluiten', total: 'Totaal', perMonth: 'per maand',
  perYear: 'per jaar', week: 'Week', challenge: '52-weken uitdaging', assets: 'Activa',
  liabilities: 'Passiva', planned: 'Gepland', spent: 'Uitgegeven', left: 'Over',
  addBill: 'Rekening toevoegen', addSubscription: 'Abonnement toevoegen', addGoal: 'Doel toevoegen',
  update: 'Bijwerken', groceries: 'Boodschappen', meals: 'Maaltijden', day: 'Dag', slot: 'Maaltijd',
  qty: 'Aantal', bought: 'Gekocht', markPaid: 'Markeer als betaald', markUnpaid: 'Markeer als onbetaald',
  cancelSaving: 'Annuleren en besparen', cancelAllSaving: 'Alle abonnementen opzeggen zou besparen', cashFlow: 'Kasstroom', spendingByCategory: 'Uitgaven per categorie',
  noTransactions: 'Nog geen transacties.', selectCategory: 'Kies een categorie', currency: 'Valuta',  liveRates: 'Livekoersen bijgewerkt', offlineRates: 'Offline — laatste / vaste koersen weergegeven', refresh: 'Vernieuwen', analytics: 'Analyse', dailyBurnRate: 'Dagelijkse uitgaven', monthOverMonth: 'Maand-op-maand', topCategory: 'Topcategorie', averageDailySpend: 'Gemiddelde dagelijkse uitgaven', projectedMonthEnd: 'Verwachte uitgaven einde maand', exportCsv: 'CSV exporteren', paymentMethod: 'Betaalmethode', budgetMonth: 'Budgetmaand', displayCurrency: 'Weergavevaluta', searchCurrencies: 'Valuta zoeken', noCurrencyMatch: 'Geen valuta komt overeen met deze zoekopdracht.', rateUnavailableUsd: 'Nog geen livekoers voor deze valuta — bedragen worden in USD weergegeven.', colorScheme: 'Kleurenschema', enterValidAmount: 'Voer een geldig bedrag in.', completeRequiredFields: 'Vul de verplichte velden in.', amountsSavedUsd: 'Bedragen worden in USD opgeslagen. De gekozen valuta geldt voor weergave en invoer.', rateSource: 'Koersbron', lastUpdate: 'Laatst bijgewerkt', fixedFallbackRate: 'Vaste terugvalkoers', fetchingRates: 'Livekoersen ophalen…', noEntriesYet: 'Nog geen vermeldingen.', recordExpenseToSee: 'Voeg een uitgave toe om de verdeling te zien.', paycheckForecastNote: 'Salarisplannen zijn prognoses. Registreer werkelijke inkomsten bij Transacties.', undo: 'Ongedaan maken', transactionDeleted: 'Transactie verwijderd', recurring: 'Terugkerend', addRecurring: 'Terugkerende transactie toevoegen', startMonth: 'Startmaand', endMonth: 'Eindmaand', occurrences: 'Aantal keren', unlimited: 'Geen einde', dayOfMonth: 'Dag van de maand', backup: 'Back-up en herstel', exportBackup: 'Back-up exporteren (JSON)', importBackup: 'Back-up importeren (JSON)', backupInvalid: 'Dit back-upbestand is ongeldig. Je gegevens zijn niet gewijzigd.', backupImported: 'Back-up hersteld.', backupExported: 'Back-up gedownload.', noRecurring: 'Nog geen terugkerende transacties.', recurringNote: 'Terugkerende transacties worden elke maand automatisch toegevoegd.', backupNote: 'Exporteren downloadt een JSON-bestand met al je gegevens — transacties, terugkerende regels, instellingen en valuta. Importeren vervangt je huidige gegevens, dus exporteer eerst als je ze wilt bewaren.', cpiSource: 'Amerikaanse consumentenprijsinflatie (Wereldbank)', currentYearDetailed: 'Dit jaar — gedetailleerd', forecast: 'Prognose', forecastMethod: 'Prognose = je gemiddelde maandelijkse inkomsten en uitgaven van de afgelopen 3 maanden, verhoogd met de verwachte stijging. De stijging begint bij de laatste Amerikaanse consumentenprijsinflatie en beweegt halverwege richting je eigen uitgaventendens.', history: 'Geschiedenis', monthlyTotals: 'Maandtotalen', ownTrendSource: 'Je eigen uitgaventendens (offline-reserve)', previousYearTotals: 'Vorig jaar — alleen totalen', projectedExpenses: 'Verwachte uitgaven', projectedIncome: 'Verwachte inkomsten', projectedIncrement: 'Verwachte stijging', projectedNet: 'Verwacht netto', recentAverage: 'Gemiddelde van de laatste 3 maanden', selectMonth: 'Maand', totalsOnlyNote: 'Van vorig jaar worden alleen maandtotalen bewaard, geen losse transacties.', vsLastYear: 'vs zelfde maand vorig jaar', yearEndTotal: 'Verwacht jaareinde-totaal', yoyExpense: 'Verandering in je uitgaven vs vorig jaar'
}

const de: Dict = {
  appTitle: 'Monatlicher Budgetplaner', tagline: 'Plane jeden Euro, jeden Monat.',
  dashboard: 'Dashboard', transactions: 'Transaktionen', categoryBudgets: 'Budgets nach Kategorie',
  billsTracker: 'Rechnungsverfolgung', paycheckPlanner: 'Gehaltsplaner', subscriptions: 'Abonnements',
  debtPayoff: 'Schuldenabbau', savingsGoals: 'Sparziele', netWorth: 'Nettovermögen',
  mealGrocery: 'Mahlzeiten & Einkauf', settings: 'Einstellungen', remainingBudget: 'Verbleibendes Budget',
  moreSections: 'Weitere Bereiche', income: 'Einnahmen', expenses: 'Ausgaben', net: 'Netto',
  savingsRate: 'Sparquote', addTransaction: 'Transaktion hinzufügen', editTransaction: 'Transaktion bearbeiten',
  delete: 'Löschen', save: 'Speichern', cancel: 'Abbrechen', search: 'Suchen',
  searchPlaceholder: 'Transaktionen suchen…', all: 'Alle', type: 'Typ', category: 'Kategorie',
  amount: 'Betrag', date: 'Datum', description: 'Beschreibung', name: 'Name',
  paid: 'Bezahlt', unpaid: 'Unbezahlt', overdue: 'Überfällig', upcoming: 'Bevorstehend', due: 'Fällig',
  monthly: 'Monatlich', yearly: 'Jährlich', remaining: 'Verbleibend', target: 'Ziel',
  saved: 'Gespart', progress: 'Fortschritt', resetDemo: 'Demodaten zurücksetzen', clearAll: 'Alles löschen',
  language: 'Sprache', billAlertWindow: 'Warnfenster für Rechnungen', days: 'Tage',
  confirmReset: 'Demomonat wiederherstellen? Deine Änderungen werden ersetzt.',
  confirmClear: 'Alle Transaktionen, Rechnungen und Abonnements löschen? Dies kann nicht rückgängig gemacht werden.',
  add: 'Hinzufügen', edit: 'Bearbeiten', close: 'Schließen', total: 'Gesamt', perMonth: 'pro Monat',
  perYear: 'pro Jahr', week: 'Woche', challenge: '52-Wochen-Challenge', assets: 'Vermögen',
  liabilities: 'Verbindlichkeiten', planned: 'Geplant', spent: 'Ausgegeben', left: 'Übrig',
  addBill: 'Rechnung hinzufügen', addSubscription: 'Abonnement hinzufügen', addGoal: 'Ziel hinzufügen',
  update: 'Aktualisieren', groceries: 'Lebensmittel', meals: 'Mahlzeiten', day: 'Tag', slot: 'Mahlzeit',
  qty: 'Menge', bought: 'Gekauft', markPaid: 'Als bezahlt markieren', markUnpaid: 'Als unbezahlt markieren',
  cancelSaving: 'Abbrechen und sparen', cancelAllSaving: 'Alle Abonnements zu kündigen würde sparen', cashFlow: 'Cashflow', spendingByCategory: 'Ausgaben nach Kategorie',
  noTransactions: 'Noch keine Transaktionen.', selectCategory: 'Kategorie wählen', currency: 'Währung',  liveRates: 'Live-Kurse aktualisiert', offlineRates: 'Offline — letzte / feste Kurse angezeigt', refresh: 'Aktualisieren', analytics: 'Analyse', dailyBurnRate: 'Tägliche Ausgaben', monthOverMonth: 'Monat im Vergleich', topCategory: 'Top-Kategorie', averageDailySpend: 'Durchschnittliche Tagesausgaben', projectedMonthEnd: 'Prognostizierte Monatsendausgaben', exportCsv: 'CSV exportieren', paymentMethod: 'Zahlungsmethode', budgetMonth: 'Budgetmonat', displayCurrency: 'Anzeigewährung', searchCurrencies: 'Währung suchen', noCurrencyMatch: 'Keine Währung passt zu dieser Suche.', rateUnavailableUsd: 'Für diese Währung gibt es noch keinen Live-Kurs — Beträge werden in USD angezeigt.', colorScheme: 'Farbschema', enterValidAmount: 'Gib einen gültigen Betrag ein.', completeRequiredFields: 'Fülle die Pflichtfelder aus.', amountsSavedUsd: 'Beträge werden in USD gespeichert. Die gewählte Währung gilt für Anzeige und Eingabe.', rateSource: 'Wechselkursquelle', lastUpdate: 'Letzte Aktualisierung', fixedFallbackRate: 'Fester Ersatzkurs', fetchingRates: 'Live-Wechselkurse werden geladen…', noEntriesYet: 'Noch keine Einträge.', recordExpenseToSee: 'Buche eine Ausgabe für die Aufschlüsselung.', paycheckForecastNote: 'Gehaltspläne sind Prognosen. Erfasse tatsächliche Einnahmen unter Transaktionen.', undo: 'Rückgängig', transactionDeleted: 'Transaktion gelöscht', recurring: 'Wiederkehrend', addRecurring: 'Wiederkehrende Transaktion hinzufügen', startMonth: 'Startmonat', endMonth: 'Endmonat', occurrences: 'Wiederholungen', unlimited: 'Kein Ende', dayOfMonth: 'Tag im Monat', backup: 'Sichern & wiederherstellen', exportBackup: 'Sicherung exportieren (JSON)', importBackup: 'Sicherung importieren (JSON)', backupInvalid: 'Diese Sicherungsdatei ist ungültig. Deine Daten wurden nicht geändert.', backupImported: 'Sicherung wiederhergestellt.', backupExported: 'Sicherung heruntergeladen.', noRecurring: 'Noch keine wiederkehrenden Transaktionen.', recurringNote: 'Wiederkehrende Transaktionen werden jeden Monat automatisch hinzugefügt.', backupNote: 'Der Export lädt eine JSON-Datei mit allen deinen Daten herunter — Transaktionen, wiederkehrende Regeln, Einstellungen und Währung. Der Import ersetzt deine aktuellen Daten, also exportiere zuerst, wenn du sie behalten willst.', cpiSource: 'US-Verbraucherpreisinflation (Weltbank)', currentYearDetailed: 'Dieses Jahr — detailliert', forecast: 'Prognose', forecastMethod: 'Prognose = deine durchschnittlichen monatlichen Einnahmen und Ausgaben der letzten 3 Monate, erhöht um den erwarteten Anstieg. Der Anstieg geht von der neuesten US-Verbraucherpreisinflation aus und bewegt sich halb in Richtung deines eigenen Ausgabentrends.', history: 'Verlauf', monthlyTotals: 'Monatssummen', ownTrendSource: 'Dein eigener Ausgabentrend (Offline-Ersatz)', previousYearTotals: 'Letztes Jahr — nur Summen', projectedExpenses: 'Prognostizierte Ausgaben', projectedIncome: 'Prognostizierte Einnahmen', projectedIncrement: 'Erwarteter Anstieg', projectedNet: 'Prognostiziertes Netto', recentAverage: 'Durchschnitt der letzten 3 Monate', selectMonth: 'Monat', totalsOnlyNote: 'Vom letzten Jahr werden nur Monatssummen gespeichert, keine einzelnen Transaktionen.', vsLastYear: 'vs gleicher Monat Vorjahr', yearEndTotal: 'Prognostizierte Jahressumme', yoyExpense: 'Deine Ausgabenänderung vs Vorjahr'
}

const it: Dict = {
  appTitle: 'Pianificatore di Budget Mensile', tagline: 'Pianifica ogni euro, ogni mese.',
  dashboard: 'Dashboard', transactions: 'Transazioni', categoryBudgets: 'Budget per categoria',
  billsTracker: 'Monitoraggio bollette', paycheckPlanner: 'Pianificatore stipendio', subscriptions: 'Abbonamenti',
  debtPayoff: 'Estinzione debiti', savingsGoals: 'Obiettivi di risparmio', netWorth: 'Patrimonio netto',
  mealGrocery: 'Pasti e spesa', settings: 'Impostazioni', remainingBudget: 'Budget rimanente',
  moreSections: 'Altre sezioni', income: 'Entrate', expenses: 'Spese', net: 'Netto',
  savingsRate: 'Tasso di risparmio', addTransaction: 'Aggiungi transazione', editTransaction: 'Modifica transazione',
  delete: 'Elimina', save: 'Salva', cancel: 'Annulla', search: 'Cerca',
  searchPlaceholder: 'Cerca transazioni…', all: 'Tutti', type: 'Tipo', category: 'Categoria',
  amount: 'Importo', date: 'Data', description: 'Descrizione', name: 'Nome',
  paid: 'Pagato', unpaid: 'Non pagato', overdue: 'Scaduto', upcoming: 'In arrivo', due: 'Scadenza',
  monthly: 'Mensile', yearly: 'Annuale', remaining: 'Rimanente', target: 'Obiettivo',
  saved: 'Risparmiato', progress: 'Progresso', resetDemo: 'Ripristina dati demo', clearAll: 'Cancella tutto',
  language: 'Lingua', billAlertWindow: 'Finestra di avviso bollette', days: 'giorni',
  confirmReset: 'Ripristinare il mese demo? Le modifiche verranno sostituite.',
  confirmClear: 'Eliminare tutte le transazioni, le bollette e gli abbonamenti? Non si può annullare.',
  add: 'Aggiungi', edit: 'Modifica', close: 'Chiudi', total: 'Totale', perMonth: 'al mese',
  perYear: 'all’anno', week: 'Settimana', challenge: 'Sfida 52 settimane', assets: 'Attività',
  liabilities: 'Passività', planned: 'Pianificato', spent: 'Speso', left: 'Rimanente',
  addBill: 'Aggiungi bolletta', addSubscription: 'Aggiungi abbonamento', addGoal: 'Aggiungi obiettivo',
  update: 'Aggiorna', groceries: 'Spesa', meals: 'Pasti', day: 'Giorno', slot: 'Pasto',
  qty: 'Qtà', bought: 'Comprato', markPaid: 'Segna come pagato', markUnpaid: 'Segna come non pagato',
  cancelSaving: 'Annulla e risparmia', cancelAllSaving: 'Annullare tutti gli abbonamenti farebbe risparmiare', cashFlow: 'Flusso di cassa', spendingByCategory: 'Spese per categoria',
  noTransactions: 'Ancora nessuna transazione.', selectCategory: 'Seleziona una categoria', currency: 'Valuta',  liveRates: 'Tassi in tempo reale aggiornati', offlineRates: 'Offline — ultimi tassi / tassi fissi mostrati', refresh: 'Aggiorna', analytics: 'Analisi', dailyBurnRate: 'Spesa giornaliera', monthOverMonth: 'Mese su mese', topCategory: 'Categoria principale', averageDailySpend: 'Spesa media giornaliera', projectedMonthEnd: 'Spesa prevista a fine mese', exportCsv: 'Esporta CSV', paymentMethod: 'Metodo di pagamento', budgetMonth: 'Mese del budget', displayCurrency: 'Valuta di visualizzazione', searchCurrencies: 'Cerca una valuta', noCurrencyMatch: 'Nessuna valuta corrisponde a questa ricerca.', rateUnavailableUsd: 'Ancora nessun tasso in tempo reale per questa valuta — gli importi sono mostrati in USD.', colorScheme: 'Combinazione di colori', enterValidAmount: 'Inserisci un importo valido.', completeRequiredFields: 'Compila i campi obbligatori.', amountsSavedUsd: 'Gli importi sono salvati in USD. La valuta scelta vale per visualizzazione e inserimento.', rateSource: 'Fonte del tasso', lastUpdate: 'Ultimo aggiornamento', fixedFallbackRate: 'Tasso fisso di riserva', fetchingRates: 'Caricamento dei tassi aggiornati…', noEntriesYet: 'Nessuna voce per ora.', recordExpenseToSee: 'Registra una spesa per vedere il dettaglio.', paycheckForecastNote: 'I piani sono previsioni. Registra le entrate effettive nei Movimenti.', undo: 'Annulla', transactionDeleted: 'Transazione eliminata', recurring: 'Ricorrenti', addRecurring: 'Aggiungi transazione ricorrente', startMonth: 'Mese iniziale', endMonth: 'Mese finale', occurrences: 'Ripetizioni', unlimited: 'Senza fine', dayOfMonth: 'Giorno del mese', backup: 'Backup e ripristino', exportBackup: 'Esporta backup (JSON)', importBackup: 'Importa backup (JSON)', backupInvalid: 'Questo file di backup non è valido. I dati non sono stati modificati.', backupImported: 'Backup ripristinato.', backupExported: 'Backup scaricato.', noRecurring: 'Ancora nessuna transazione ricorrente.', recurringNote: 'Le transazioni ricorrenti vengono aggiunte automaticamente ogni mese.', backupNote: 'L’esportazione scarica un file JSON con tutti i dati — transazioni, regole ricorrenti, impostazioni e valuta. L’importazione sostituisce i dati attuali: esporta prima se vuoi conservarli.', cpiSource: 'Inflazione dei prezzi al consumo USA (Banca Mondiale)', currentYearDetailed: 'Quest’anno — dettagliato', forecast: 'Previsione', forecastMethod: 'Previsione = entrate e spese medie mensili degli ultimi 3 mesi, aumentate dell’incremento previsto. L’incremento parte dall’ultima inflazione dei prezzi al consumo negli USA e si sposta a metà strada verso la tua tendenza di spesa.', history: 'Cronologia', monthlyTotals: 'Totali mensili', ownTrendSource: 'La tua tendenza di spesa (riserva offline)', previousYearTotals: 'L’anno scorso — solo totali', projectedExpenses: 'Spese previste', projectedIncome: 'Entrate previste', projectedIncrement: 'Incremento previsto', projectedNet: 'Netto previsto', recentAverage: 'Media degli ultimi 3 mesi', selectMonth: 'Mese', totalsOnlyNote: 'Dello scorso anno si conservano solo i totali mensili, non le singole transazioni.', vsLastYear: 'vs stesso mese anno scorso', yearEndTotal: 'Totale previsto di fine anno', yoyExpense: 'Variazione delle tue spese vs anno scorso'
}

const pt: Dict = {
  appTitle: 'Planejador de Orçamento Mensal', tagline: 'Planeje cada real, cada mês.',
  dashboard: 'Painel', transactions: 'Transações', categoryBudgets: 'Orçamentos por categoria',
  billsTracker: 'Contas a pagar', paycheckPlanner: 'Planejador de salário', subscriptions: 'Assinaturas',
  debtPayoff: 'Quitação de dívidas', savingsGoals: 'Metas de economia', netWorth: 'Patrimônio líquido',
  mealGrocery: 'Refeições e compras', settings: 'Configurações', remainingBudget: 'Orçamento restante',
  moreSections: 'Mais seções', income: 'Receitas', expenses: 'Despesas', net: 'Líquido',
  savingsRate: 'Taxa de poupança', addTransaction: 'Adicionar transação', editTransaction: 'Editar transação',
  delete: 'Excluir', save: 'Salvar', cancel: 'Cancelar', search: 'Pesquisar',
  searchPlaceholder: 'Pesquisar transações…', all: 'Tudo', type: 'Tipo', category: 'Categoria',
  amount: 'Valor', date: 'Data', description: 'Descrição', name: 'Nome',
  paid: 'Pago', unpaid: 'Não pago', overdue: 'Vencido', upcoming: 'Próximo', due: 'Vencimento',
  monthly: 'Mensal', yearly: 'Anual', remaining: 'Restante', target: 'Meta',
  saved: 'Economizado', progress: 'Progresso', resetDemo: 'Restaurar dados de demonstração', clearAll: 'Apagar tudo',
  language: 'Idioma', billAlertWindow: 'Janela de alerta de contas', days: 'dias',
  confirmReset: 'Restaurar o mês de demonstração? Suas alterações serão substituídas.',
  confirmClear: 'Excluir todas as transações, contas e assinaturas? Isso não pode ser desfeito.',
  add: 'Adicionar', edit: 'Editar', close: 'Fechar', total: 'Total', perMonth: 'por mês',
  perYear: 'por ano', week: 'Semana', challenge: 'Desafio de 52 semanas', assets: 'Ativos',
  liabilities: 'Passivos', planned: 'Planejado', spent: 'Gasto', left: 'Restante',
  addBill: 'Adicionar conta', addSubscription: 'Adicionar assinatura', addGoal: 'Adicionar meta',
  update: 'Atualizar', groceries: 'Compras', meals: 'Refeições', day: 'Dia', slot: 'Refeição',
  qty: 'Qtd.', bought: 'Comprado', markPaid: 'Marcar como pago', markUnpaid: 'Marcar como não pago',
  cancelSaving: 'Cancelar e economizar', cancelAllSaving: 'Cancelar todas as assinaturas economizaria', cashFlow: 'Fluxo de caixa', spendingByCategory: 'Gastos por categoria',
  noTransactions: 'Ainda não há transações.', selectCategory: 'Selecione uma categoria', currency: 'Moeda',  liveRates: 'Taxas ao vivo atualizadas', offlineRates: 'Offline — mostrando últimas / taxas fixas', refresh: 'Atualizar', analytics: 'Análise', dailyBurnRate: 'Gasto diário', monthOverMonth: 'Mês a mês', topCategory: 'Categoria principal', averageDailySpend: 'Gasto diário médio', projectedMonthEnd: 'Gasto previsto no fim do mês', exportCsv: 'Exportar CSV', paymentMethod: 'Método de pagamento', budgetMonth: 'Mês do orçamento', displayCurrency: 'Moeda de apresentação', searchCurrencies: 'Pesquisar moedas', noCurrencyMatch: 'Nenhuma moeda corresponde a essa pesquisa.', rateUnavailableUsd: 'Ainda não há taxa ao vivo para esta moeda — os valores são mostrados em USD.', colorScheme: 'Esquema de cores', enterValidAmount: 'Introduza um valor válido.', completeRequiredFields: 'Preencha os campos obrigatórios.', amountsSavedUsd: 'Os valores são guardados em USD. A moeda selecionada aplica-se à apresentação e introdução.', rateSource: 'Fonte da taxa', lastUpdate: 'Última atualização', fixedFallbackRate: 'Taxa fixa de recurso', fetchingRates: 'A obter taxas em tempo real…', noEntriesYet: 'Ainda sem registos.', recordExpenseToSee: 'Registe uma despesa para ver a distribuição.', paycheckForecastNote: 'Os planos são previsões. Registe o rendimento real em Transações.', undo: 'Desfazer', transactionDeleted: 'Transação excluída', recurring: 'Recorrentes', addRecurring: 'Adicionar transação recorrente', startMonth: 'Mês inicial', endMonth: 'Mês final', occurrences: 'Ocorrências', unlimited: 'Sem fim', dayOfMonth: 'Dia do mês', backup: 'Cópia de segurança', exportBackup: 'Exportar cópia (JSON)', importBackup: 'Importar cópia (JSON)', backupInvalid: 'Este ficheiro não é válido. Os teus dados não foram alterados.', backupImported: 'Cópia restaurada.', backupExported: 'Cópia descarregada.', noRecurring: 'Ainda não há transações recorrentes.', recurringNote: 'As transações recorrentes são adicionadas automaticamente todos os meses.', backupNote: 'A exportação transfere um ficheiro JSON com todos os teus dados — transações, regras recorrentes, definições e moeda. A importação substitui os teus dados atuais, por isso exporta primeiro se os quiseres guardar.', cpiSource: 'Inflação de preços ao consumidor dos EUA (Banco Mundial)', currentYearDetailed: 'Este ano — detalhado', forecast: 'Previsão', forecastMethod: 'A previsão é a tua receita e despesa mensal média dos últimos 3 meses, aumentada pelo incremento previsto. O incremento parte da inflação de preços ao consumidor mais recente dos EUA e move-se a meio caminho em direção à tua própria tendência de gastos.', history: 'Histórico', monthlyTotals: 'Totais mensais', ownTrendSource: 'A tua própria tendência de gastos (reserva offline)', previousYearTotals: 'Ano passado — só totais', projectedExpenses: 'Despesa prevista', projectedIncome: 'Receita prevista', projectedIncrement: 'Incremento previsto', projectedNet: 'Líquido previsto', recentAverage: 'Média dos últimos 3 meses', selectMonth: 'Mês', totalsOnlyNote: 'Do ano passado guardam-se só os totais mensais, não as transações.', vsLastYear: 'vs mesmo mês do ano passado', yearEndTotal: 'Total previsto no fim do ano', yoyExpense: 'Variação dos teus gastos vs ano passado'
}

const ar: Dict = {
  appTitle: 'مخطط الميزانية الشهرية', tagline: 'خطط لكل دولار، كل شهر.',
  dashboard: 'لوحة التحكم', transactions: 'المعاملات', categoryBudgets: 'الميزانيات حسب الفئة',
  billsTracker: 'تتبع الفواتير', paycheckPlanner: 'مخطط الراتب', subscriptions: 'الاشتراكات',
  debtPayoff: 'سداد الديون', savingsGoals: 'أهداف الادخار', netWorth: 'صافي الثروة',
  mealGrocery: 'الوجبات والبقالة', settings: 'الإعدادات', remainingBudget: 'الميزانية المتبقية',
  moreSections: 'أقسام أخرى', income: 'الدخل', expenses: 'المصروفات', net: 'الصافي',
  savingsRate: 'معدل الادخار', addTransaction: 'إضافة معاملة', editTransaction: 'تعديل المعاملة',
  delete: 'حذف', save: 'حفظ', cancel: 'إلغاء', search: 'بحث',
  searchPlaceholder: 'ابحث في المعاملات…', all: 'الكل', type: 'النوع', category: 'الفئة',
  amount: 'المبلغ', date: 'التاريخ', description: 'الوصف', name: 'الاسم',
  paid: 'مدفوع', unpaid: 'غير مدفوع', overdue: 'متأخر', upcoming: 'قادم', due: 'الاستحقاق',
  monthly: 'شهري', yearly: 'سنوي', remaining: 'المتبقي', target: 'الهدف',
  saved: 'تم ادخاره', progress: 'التقدم', resetDemo: 'استعادة بيانات العرض', clearAll: 'مسح الكل',
  language: 'اللغة', billAlertWindow: 'نافذة تنبيه الفواتير', days: 'أيام',
  confirmReset: 'استعادة شهر العرض؟ سيتم استبدال تغييراتك.',
  confirmClear: 'حذف جميع المعاملات والفواتير والاشتراكات؟ لا يمكن التراجع عن هذا.',
  add: 'إضافة', edit: 'تعديل', close: 'إغلاق', total: 'المجموع', perMonth: 'شهريًا',
  perYear: 'سنويًا', week: 'أسبوع', challenge: 'تحدي 52 أسبوعًا', assets: 'الأصول',
  liabilities: 'الالتزامات', planned: 'المخطط', spent: 'المنفق', left: 'المتبقي',
  addBill: 'إضافة فاتورة', addSubscription: 'إضافة اشتراك', addGoal: 'إضافة هدف',
  update: 'تحديث', groceries: 'البقالة', meals: 'الوجبات', day: 'اليوم', slot: 'الوجبة',
  qty: 'الكمية', bought: 'تم شراؤه', markPaid: 'تحديد كمدفوع', markUnpaid: 'تحديد كغير مدفوع',
  cancelSaving: 'إلغاء وحفظ', cancelAllSaving: 'إلغاء جميع الاشتراكات سيوفر', cashFlow: 'التدفق النقدي', spendingByCategory: 'الإنفاق حسب الفئة',
  noTransactions: 'لا توجد معاملات بعد.', selectCategory: 'اختر فئة', currency: 'العملة',  liveRates: 'تم تحديث الأسعار المباشرة', offlineRates: 'دون اتصال — يتم عرض آخر الأسعار / الأسعار الثابتة', refresh: 'تحديث', analytics: 'التحليلات', dailyBurnRate: 'معدل الإنفاق اليومي', monthOverMonth: 'شهرًا بشهر', topCategory: 'الفئة الأعلى', averageDailySpend: 'متوسط الإنفاق اليومي', projectedMonthEnd: 'الإنفاق المتوقع في نهاية الشهر', exportCsv: 'تصدير CSV', paymentMethod: 'طريقة الدفع', budgetMonth: 'شهر الميزانية', displayCurrency: 'عملة العرض', searchCurrencies: 'ابحث عن عملة', noCurrencyMatch: 'لا توجد عملة تطابق هذا البحث.', rateUnavailableUsd: 'لا يوجد سعر مباشر لهذه العملة بعد — تُعرض المبالغ بالدولار الأمريكي.', colorScheme: 'نظام الألوان', enterValidAmount: 'أدخل مبلغًا صالحًا.', completeRequiredFields: 'أكمل الحقول المطلوبة.', amountsSavedUsd: 'تُحفظ المبالغ بالدولار الأمريكي. تُستخدم العملة المختارة للعرض والإدخال.', rateSource: 'مصدر سعر الصرف', lastUpdate: 'آخر تحديث', fixedFallbackRate: 'سعر ثابت احتياطي', fetchingRates: 'جارٍ جلب أسعار الصرف المباشرة…', noEntriesYet: 'لا توجد سجلات بعد.', recordExpenseToSee: 'سجّل مصروفًا لعرض التوزيع حسب الفئة.', paycheckForecastNote: 'خطط الرواتب تقديرية. سجّل الدخل الفعلي في المعاملات.', undo: 'تراجع', transactionDeleted: 'تم حذف المعاملة', recurring: 'متكررة', addRecurring: 'إضافة معاملة متكررة', startMonth: 'شهر البدء', endMonth: 'شهر الانتهاء', occurrences: 'مرات التكرار', unlimited: 'بلا نهاية', dayOfMonth: 'يوم الشهر', backup: 'نسخ احتياطي واستعادة', exportBackup: 'تصدير نسخة احتياطية (JSON)', importBackup: 'استيراد نسخة احتياطية (JSON)', backupInvalid: 'ملف النسخة الاحتياطية غير صالح. لم يتم تغيير بياناتك.', backupImported: 'تمت استعادة النسخة الاحتياطية.', backupExported: 'تم تنزيل النسخة الاحتياطية.', noRecurring: 'لا توجد معاملات متكررة بعد.', recurringNote: 'تُضاف المعاملات المتكررة تلقائيًا كل شهر.', backupNote: 'التصدير ينزّل ملف JSON فيه كل بياناتك — المعاملات والقواعد المتكررة والإعدادات والعملة. الاستيراد يستبدل بياناتك الحالية، فصدّر أولًا إذا أردت الاحتفاظ بها.', cpiSource: 'تضخم أسعار المستهلك في الولايات المتحدة (البنك الدولي)', currentYearDetailed: 'هذه السنة — مفصّل', forecast: 'التوقعات', forecastMethod: 'التوقع = متوسط دخلك وإنفاقك الشهري خلال آخر 3 أشهر، مرفوعًا بنسبة الزيادة المتوقعة. تبدأ الزيادة من أحدث تضخم في أسعار المستهلك في الولايات المتحدة، ثم تتحرك إلى منتصف الطريق نحو اتجاه إنفاقك.', history: 'السجل', monthlyTotals: 'المجاميع الشهرية', ownTrendSource: 'اتجاه إنفاقك الخاص (بديل دون اتصال)', previousYearTotals: 'السنة الماضية — المجاميع فقط', projectedExpenses: 'المصروفات المتوقعة', projectedIncome: 'الدخل المتوقع', projectedIncrement: 'الزيادة المتوقعة', projectedNet: 'الصافي المتوقع', recentAverage: 'متوسط آخر 3 أشهر', selectMonth: 'الشهر', totalsOnlyNote: 'للسنة الماضية تُحفظ المجاميع الشهرية فقط — لا المعاملات الفردية.', vsLastYear: 'مقارنة بنفس الشهر من السنة الماضية', yearEndTotal: 'المجموع المتوقع في نهاية السنة', yoyExpense: 'تغيّر إنفاقك مقارنة بالسنة الماضية'
}

const zh: Dict = {
  appTitle: '月度预算规划器', tagline: '每月规划每一分钱。',
  dashboard: '仪表盘', transactions: '交易', categoryBudgets: '分类预算',
  billsTracker: '账单追踪', paycheckPlanner: '工资规划', subscriptions: '订阅',
  debtPayoff: '还清债务', savingsGoals: '储蓄目标', netWorth: '净资产',
  mealGrocery: '膳食与购物', settings: '设置', remainingBudget: '剩余预算',
  moreSections: '更多栏目', income: '收入', expenses: '支出', net: '净额',
  savingsRate: '储蓄率', addTransaction: '添加交易', editTransaction: '编辑交易',
  delete: '删除', save: '保存', cancel: '取消', search: '搜索',
  searchPlaceholder: '搜索交易…', all: '全部', type: '类型', category: '类别',
  amount: '金额', date: '日期', description: '描述', name: '名称',
  paid: '已付', unpaid: '未付', overdue: '已逾期', upcoming: '即将到期', due: '到期',
  monthly: '每月', yearly: '每年', remaining: '剩余', target: '目标',
  saved: '已存', progress: '进度', resetDemo: '恢复演示数据', clearAll: '清除全部',
  language: '语言', billAlertWindow: '账单提醒窗口', days: '天',
  confirmReset: '恢复演示月份吗？你的更改将被替换。',
  confirmClear: '删除所有交易、账单和订阅吗？此操作无法撤销。',
  add: '添加', edit: '编辑', close: '关闭', total: '总计', perMonth: '每月',
  perYear: '每年', week: '周', challenge: '52周挑战', assets: '资产',
  liabilities: '负债', planned: '计划', spent: '已花', left: '剩余',
  addBill: '添加账单', addSubscription: '添加订阅', addGoal: '添加目标',
  update: '更新', groceries: '购物', meals: '餐食', day: '日期', slot: '餐次',
  qty: '数量', bought: '已购买', markPaid: '标记为已付', markUnpaid: '标记为未付',
  cancelSaving: '取消并保存', cancelAllSaving: '取消所有订阅将节省', cashFlow: '现金流', spendingByCategory: '按类别支出',
  noTransactions: '暂无交易。', selectCategory: '选择类别', currency: '货币',  liveRates: '实时汇率已更新', offlineRates: '离线 — 显示上次 / 固定汇率', refresh: '刷新', analytics: '分析', dailyBurnRate: '每日支出', monthOverMonth: '环比', topCategory: '最大类别', averageDailySpend: '日均支出', projectedMonthEnd: '预计月末支出', exportCsv: '导出 CSV', paymentMethod: '付款方式', budgetMonth: '预算月份', displayCurrency: '显示货币', searchCurrencies: '搜索货币', noCurrencyMatch: '没有货币符合此搜索。', rateUnavailableUsd: '该货币暂无实时汇率——金额以美元显示。', colorScheme: '配色方案', enterValidAmount: '请输入有效的金额。', completeRequiredFields: '请填写必填字段。', amountsSavedUsd: '金额以美元保存。所选货币用于显示和输入。', rateSource: '汇率来源', lastUpdate: '上次更新', fixedFallbackRate: '固定备用汇率', fetchingRates: '正在获取实时汇率…', noEntriesYet: '暂无记录。', recordExpenseToSee: '记录一笔支出即可查看分类明细。', paycheckForecastNote: '工资计划是预测值。请在交易中记录实际收入。', undo: '撤销', transactionDeleted: '交易已删除', recurring: '定期', addRecurring: '添加定期交易', startMonth: '开始月份', endMonth: '结束月份', occurrences: '次数', unlimited: '无结束', dayOfMonth: '每月几号', backup: '备份与恢复', exportBackup: '导出备份 (JSON)', importBackup: '导入备份 (JSON)', backupInvalid: '此备份文件无效。你的数据未被更改。', backupImported: '备份已恢复。', backupExported: '备份已下载。', noRecurring: '暂无定期交易。', recurringNote: '定期交易每月自动添加。', backupNote: '导出会下载包含全部数据的 JSON 文件——交易、定期规则、设置和货币。导入会替换当前数据，如需保留请先导出。', cpiSource: '美国消费价格通胀（世界银行）', currentYearDetailed: '今年——明细', forecast: '预测', forecastMethod: '预测 = 过去 3 个月的月均收入和支出，再乘以预计涨幅。涨幅以美国最新消费价格通胀为起点，再向你自己的支出趋势移动一半。', history: '历史', monthlyTotals: '月度合计', ownTrendSource: '你自己的支出趋势（离线备用）', previousYearTotals: '去年——仅合计', projectedExpenses: '预计支出', projectedIncome: '预计收入', projectedIncrement: '预计涨幅', projectedNet: '预计净额', recentAverage: '近 3 个月平均', selectMonth: '月份', totalsOnlyNote: '去年仅保留月度合计，不保存单笔交易。', vsLastYear: '与去年同月相比', yearEndTotal: '预计年末合计', yoyExpense: '你的支出同比变化'
}

const hi: Dict = {
  appTitle: 'मासिक बजट योजनाकार', tagline: 'हर महीने, हर रुपये की योजना बनाएं।',
  dashboard: 'डैशबोर्ड', transactions: 'लेन-देन', categoryBudgets: 'श्रेणी बजट',
  billsTracker: 'बिल ट्रैकर', paycheckPlanner: 'वेतन योजनाकार', subscriptions: 'सदस्यताएँ',
  debtPayoff: 'ऋण चुकौती', savingsGoals: 'बचत लक्ष्य', netWorth: 'कुल संपत्ति',
  mealGrocery: 'भोजन और किराना', settings: 'सेटिंग्स', remainingBudget: 'शेष बजट',
  moreSections: 'अन्य अनुभाग', income: 'आय', expenses: 'व्यय', net: 'शुद्ध',
  savingsRate: 'बचत दर', addTransaction: 'लेन-देन जोड़ें', editTransaction: 'लेन-देन संपादित करें',
  delete: 'हटाएं', save: 'सहेजें', cancel: 'रद्द करें', search: 'खोजें',
  searchPlaceholder: 'लेन-देन खोजें…', all: 'सभी', type: 'प्रकार', category: 'श्रेणी',
  amount: 'राशि', date: 'तारीख', description: 'विवरण', name: 'नाम',
  paid: 'भुगतान किया', unpaid: 'अवैतनिक', overdue: 'देर से', upcoming: 'आगामी', due: 'देय',
  monthly: 'मासिक', yearly: 'वार्षिक', remaining: 'शेष', target: 'लक्ष्य',
  saved: 'बचत', progress: 'प्रगति', resetDemo: 'डेमो डेटा रीसेट करें', clearAll: 'सभी साफ़ करें',
  language: 'भाषा', billAlertWindow: 'बिल अलर्ट विंडो', days: 'दिन',
  confirmReset: 'डेमो माह बहाल करें? आपके बदलाव बदल दिए जाएंगे।',
  confirmClear: 'सभी लेन-देन, बिल और सदस्यताएँ हटाएं? इसे वापस नहीं किया जा सकता।',
  add: 'जोड़ें', edit: 'संपादित करें', close: 'बंद करें', total: 'कुल', perMonth: 'प्रति माह',
  perYear: 'प्रति वर्ष', week: 'सप्ताह', challenge: '52-सप्ताह चुनौती', assets: 'संपत्ति',
  liabilities: 'देनदारियाँ', planned: 'नियोजित', spent: 'खर्च', left: 'शेष',
  addBill: 'बिल जोड़ें', addSubscription: 'सदस्यता जोड़ें', addGoal: 'लक्ष्य जोड़ें',
  update: 'अपडेट करें', groceries: 'किराना', meals: 'भोजन', day: 'दिन', slot: 'भोजन',
  qty: 'मात्रा', bought: 'खरीदा गया', markPaid: 'भुगतान किया चिह्नित करें', markUnpaid: 'अवैतनिक चिह्नित करें',
  cancelSaving: 'रद्द करें और बचाएं', cancelAllSaving: 'सभी सदस्यताएँ रद्द करने से बचत होगी', cashFlow: 'नकदी प्रवाह', spendingByCategory: 'श्रेणी के अनुसार व्यय',
  noTransactions: 'अभी तक कोई लेन-देन नहीं।', selectCategory: 'श्रेणी चुनें', currency: 'मुद्रा',  liveRates: 'लाइव दरें अपडेट की गईं', offlineRates: 'ऑफ़लाइन — अंतिम / निश्चित दरें दिखाई जा रही हैं', refresh: 'रीफ़्रेश करें', analytics: 'विश्लेषण', dailyBurnRate: 'दैनिक खर्च दर', monthOverMonth: 'माह-दर-माह', topCategory: 'शीर्ष श्रेणी', averageDailySpend: 'औसत दैनिक खर्च', projectedMonthEnd: 'माह-अंत अनुमानित खर्च', exportCsv: 'CSV निर्यात करें', paymentMethod: 'भुगतान विधि', budgetMonth: 'बजट माह', displayCurrency: 'प्रदर्शन मुद्रा', searchCurrencies: 'मुद्राएँ खोजें', noCurrencyMatch: 'इस खोज से कोई मुद्रा मेल नहीं खाती।', rateUnavailableUsd: 'इस मुद्रा के लिए अभी कोई लाइव दर नहीं है — राशियाँ USD में दिखाई जाती हैं।', colorScheme: 'रंग योजना', enterValidAmount: 'मान्य राशि दर्ज करें।', completeRequiredFields: 'ज़रूरी फ़ील्ड भरें।', amountsSavedUsd: 'राशियाँ USD में सहेजी जाती हैं। चुनी हुई मुद्रा प्रदर्शन और प्रविष्टि पर लागू होती है।', rateSource: 'दर का स्रोत', lastUpdate: 'अंतिम अपडेट', fixedFallbackRate: 'निश्चित वैकल्पिक दर', fetchingRates: 'लाइव दरें प्राप्त हो रही हैं…', noEntriesYet: 'अभी कोई प्रविष्टि नहीं है।', recordExpenseToSee: 'श्रेणीवार विवरण देखने के लिए खर्च दर्ज करें।', paycheckForecastNote: 'वेतन योजनाएँ अनुमान हैं। वास्तविक आय लेन-देन में दर्ज करें।', undo: 'वापस लें', transactionDeleted: 'लेन-देन हटाया गया', recurring: 'आवर्ती', addRecurring: 'आवर्ती लेन-देन जोड़ें', startMonth: 'प्रारंभ माह', endMonth: 'समाप्ति माह', occurrences: 'बार', unlimited: 'कोई अंत नहीं', dayOfMonth: 'माह का दिन', backup: 'बैकअप और पुनर्स्थापना', exportBackup: 'बैकअप निर्यात करें (JSON)', importBackup: 'बैकअप आयात करें (JSON)', backupInvalid: 'यह बैकअप फ़ाइल मान्य नहीं है। आपका डेटा नहीं बदला गया।', backupImported: 'बैकअप सफलतापूर्वक बहाल किया गया।', backupExported: 'बैकअप डाउनलोड किया गया।', noRecurring: 'अभी कोई आवर्ती लेन-देन नहीं है।', recurringNote: 'आवर्ती लेन-देन हर महीने अपने आप जोड़े जाते हैं।', backupNote: 'निर्यात से आपके सभी डेटा वाली JSON फ़ाइल डाउनलोड होती है — लेन-देन, आवर्ती नियम, सेटिंग्स और मुद्रा। आयात आपका वर्तमान डेटा बदल देता है, इसलिए रखना हो तो पहले निर्यात करें।', cpiSource: 'अमेरिकी उपभोक्ता मूल्य मुद्रास्फीति (विश्व बैंक)', currentYearDetailed: 'इस वर्ष — विस्तृत', forecast: 'पूर्वानुमान', forecastMethod: 'पूर्वानुमान = पिछले 3 महीनों की आपकी औसत मासिक आय और खर्च, अनुमानित वृद्धि से बढ़ाकर। वृद्धि अमेरिका की नवीनतम उपभोक्ता मूल्य मुद्रास्फीति से शुरू होती है और आपके अपने खर्च के रुझान की ओर आधी बढ़ती है।', history: 'इतिहास', monthlyTotals: 'मासिक कुल', ownTrendSource: 'आपका अपना खर्च रुझान (ऑफ़लाइन विकल्प)', previousYearTotals: 'पिछला वर्ष — केवल कुल', projectedExpenses: 'अनुमानित खर्च', projectedIncome: 'अनुमानित आय', projectedIncrement: 'अनुमानित वृद्धि', projectedNet: 'अनुमानित शुद्ध', recentAverage: 'पिछले 3 माह का औसत', selectMonth: 'माह', totalsOnlyNote: 'पिछले वर्ष के केवल मासिक कुल रखे जाते हैं — अलग लेन-देन नहीं।', vsLastYear: 'पिछले वर्ष के उसी माह से', yearEndTotal: 'वर्ष-अंत अनुमानित कुल', yoyExpense: 'पिछले वर्ष की तुलना में आपके खर्च में बदलाव'
}

const ur: Dict = {
  appTitle: 'ماہانہ بجٹ منصوبہ ساز', tagline: 'ہر ماہ، ہر ڈالر کی منصوبہ بندی کریں۔',
  dashboard: 'ڈیش بورڈ', transactions: 'لین دین', categoryBudgets: 'زمرہ بجٹ',
  billsTracker: 'بل ٹریکر', paycheckPlanner: 'تنخواہ منصوبہ ساز', subscriptions: 'سبسکرپشنز',
  debtPayoff: 'قرض کی ادائیگی', savingsGoals: 'بچت کے اہداف', netWorth: 'کل مالیت',
  mealGrocery: 'کھانا اور کریانہ', settings: 'ترتیبات', remainingBudget: 'باقی بجٹ',
  moreSections: 'مزید حصے', income: 'آمدنی', expenses: 'اخراجات', net: 'خالص',
  savingsRate: 'بچت کی شرح', addTransaction: 'لین دین شامل کریں', editTransaction: 'لین دین میں ترمیم کریں',
  delete: 'حذف کریں', save: 'محفوظ کریں', cancel: 'منسوخ کریں', search: 'تلاش کریں',
  searchPlaceholder: 'لین دین تلاش کریں…', all: 'سب', type: 'قسم', category: 'زمرہ',
  amount: 'رقم', date: 'تاریخ', description: 'تفصیل', name: 'نام',
  paid: 'ادا شدہ', unpaid: 'غیر ادا شدہ', overdue: 'تاخیر شدہ', upcoming: 'آئندہ', due: 'واجب الادا',
  monthly: 'ماہانہ', yearly: 'سالانہ', remaining: 'باقی', target: 'ہدف',
  saved: 'بچت', progress: 'پیش رفت', resetDemo: 'ڈیمو ڈیٹا بحال کریں', clearAll: 'سب صاف کریں',
  language: 'زبان', billAlertWindow: 'بل الرٹ ونڈو', days: 'دن',
  confirmReset: 'ڈیمو مہینہ بحال کریں؟ آپ کی تبدیلیاں بدل جائیں گی۔',
  confirmClear: 'تمام لین دین، بل اور سبسکرپشنز حذف کریں؟ یہ واپس نہیں ہو سکتا۔',
  add: 'شامل کریں', edit: 'ترمیم کریں', close: 'بند کریں', total: 'کل', perMonth: 'فی ماہ',
  perYear: 'فی سال', week: 'ہفتہ', challenge: '52 ہفتوں کا چیلنج', assets: 'اثاثے',
  liabilities: 'واجبات', planned: 'منصوبہ بند', spent: 'خرچ', left: 'باقی',
  addBill: 'بل شامل کریں', addSubscription: 'سبسکرپشن شامل کریں', addGoal: 'ہدف شامل کریں',
  update: 'اپ ڈیٹ کریں', groceries: 'کریانہ', meals: 'کھانے', day: 'دن', slot: 'کھانا',
  qty: 'مقدار', bought: 'خریدا گیا', markPaid: 'ادا شدہ نشان زد کریں', markUnpaid: 'غیر ادا شدہ نشان زد کریں',
  cancelSaving: 'منسوخ کریں اور بچائیں', cancelAllSaving: 'تمام سبسکرپشنز منسوخ کرنے سے بچت ہوگی', cashFlow: 'نقد بہاؤ', spendingByCategory: 'زمرہ کے لحاظ سے خرچ',
  noTransactions: 'ابھی تک کوئی لین دین نہیں۔', selectCategory: 'زمرہ منتخب کریں', currency: 'کرنسی',  liveRates: 'براہ راست نرخ اپ ڈیٹ ہو گئے', offlineRates: 'آف لائن — آخری / مقررہ نرخ دکھائے جا رہے ہیں', refresh: 'تازہ کریں', analytics: 'تجزیات', dailyBurnRate: 'یومیہ خرچ کی شرح', monthOverMonth: 'ماہ بہ ماہ', topCategory: 'سرفہرست زمرہ', averageDailySpend: 'اوسط یومیہ خرچ', projectedMonthEnd: 'ماہ کے آخر میں متوقع خرچ', exportCsv: 'CSV برآمد کریں', paymentMethod: 'ادائیگی کا طریقہ', budgetMonth: 'بجٹ کا مہینہ', displayCurrency: 'ظاہری کرنسی', searchCurrencies: 'کرنسیاں تلاش کریں', noCurrencyMatch: 'اس تلاش سے کوئی کرنسی میل نہیں کھاتی۔', rateUnavailableUsd: 'اس کرنسی کے لیے ابھی کوئی لائیو ریٹ نہیں ہے — رقمیں USD میں دکھائی جاتی ہیں۔', colorScheme: 'رنگ سکیم', enterValidAmount: 'درست رقم درج کریں۔', completeRequiredFields: 'ضروری خانے پُر کریں۔', amountsSavedUsd: 'رقوم امریکی ڈالر میں محفوظ ہوتی ہیں۔ منتخب کرنسی دکھانے اور درج کرنے کے لیے ہے۔', rateSource: 'شرح کا ذریعہ', lastUpdate: 'آخری اپ ڈیٹ', fixedFallbackRate: 'مقررہ متبادل شرح', fetchingRates: 'لائیو نرخ حاصل کیے جا رہے ہیں…', noEntriesYet: 'ابھی کوئی اندراج نہیں ہے۔', recordExpenseToSee: 'زمرہ وار تفصیل دیکھنے کے لیے خرچ درج کریں۔', paycheckForecastNote: 'تنخواہ کے منصوبے تخمینی ہیں۔ اصل آمدنی لین دین میں درج کریں۔', undo: 'واپس کریں', transactionDeleted: 'لین دین حذف کر دیا گیا', recurring: 'متواتر', addRecurring: 'متواتر لین دین شامل کریں', startMonth: 'آغاز کا مہینہ', endMonth: 'اختتام کا مہینہ', occurrences: 'تعداد', unlimited: 'کوئی اختتام نہیں', dayOfMonth: 'مہینے کا دن', backup: 'بیک اپ اور بحالی', exportBackup: 'بیک اپ برآمد کریں (JSON)', importBackup: 'بیک اپ درآمد کریں (JSON)', backupInvalid: 'یہ بیک اپ فائل درست نہیں ہے۔ آپ کا ڈیٹا تبدیل نہیں ہوا۔', backupImported: 'بیک اپ کامیابی سے بحال ہو گیا۔', backupExported: 'بیک اپ ڈاؤن لوڈ ہو گیا۔', noRecurring: 'ابھی کوئی متواتر لین دین نہیں ہے۔', recurringNote: 'متواتر لین دین ہر ماہ خود بخود شامل ہو جاتے ہیں۔', backupNote: 'برآمد کرنے سے آپ کے تمام ڈیٹا والی JSON فائل ڈاؤن لوڈ ہوتی ہے — لین دین، متواتر قواعد، ترتیبات اور کرنسی۔ درآمد آپ کا موجودہ ڈیٹا بدل دیتی ہے، اس لیے محفوظ رکھنا ہو تو پہلے برآمد کریں۔', cpiSource: 'امریکی صارف قیمت افراط زر (عالمی بینک)', currentYearDetailed: 'اس سال — تفصیلی', forecast: 'پیش گوئی', forecastMethod: 'پیش گوئی = پچھلے 3 مہینوں کی آپ کی اوسط ماہانہ آمدنی اور خرچ، متوقع اضافے کے ساتھ۔ اضافہ امریکہ کی تازہ ترین صارف قیمت افراط زر سے شروع ہوتا ہے اور آپ کے اپنے خرچ کے رجحان کی طرف آدھا بڑھتا ہے۔', history: 'تاریخ', monthlyTotals: 'ماہانہ کل', ownTrendSource: 'آپ کا اپنا خرچ کا رجحان (آف لائن متبادل)', previousYearTotals: 'پچھلا سال — صرف کل', projectedExpenses: 'متوقع اخراجات', projectedIncome: 'متوقع آمدنی', projectedIncrement: 'متوقع اضافہ', projectedNet: 'متوقع خالص', recentAverage: 'پچھلے 3 مہینوں کی اوسط', selectMonth: 'مہینہ', totalsOnlyNote: 'پچھلے سال کے صرف ماہانہ کل محفوظ رکھے جاتے ہیں — الگ لین دین نہیں۔', vsLastYear: 'پچھلے سال کے اسی مہینے سے', yearEndTotal: 'سال کے آخر میں متوقع کل', yoyExpense: 'پچھلے سال کے مقابلے میں آپ کے خرچ میں تبدیلی'
}

export const translations: Record<Language, Dict> = {
  en, fr, es, nl, de, it, pt, ar, zh, hi, ur,
}

export function t(lang: Language, key: TKey): string {
  return translations[lang]?.[key] ?? translations.en[key] ?? key
}
