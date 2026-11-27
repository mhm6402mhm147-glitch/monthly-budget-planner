/**
 * Currency support for the Monthly Budget Planner.
 *
 * All amounts are stored internally in USD (the demo data stays USD:
 * $3,550 income / $2,131 expenses / $1,419 net). Amounts are converted
 * ONLY for display.
 *
 * Coverage: all 154 circulating fiat currencies in ISO 4217 (active
 * codes as of November 2026, cross-checked against the ISO 4217 list
 * and the live er-api response). Excluded on purpose:
 *  - funds / unit-of-account codes (BOV, CHE, CHW, CLF, COU, MXV,
 *    USN, UYI, UYW, VED) — not currencies people pay with;
 *  - supranational / bond-market units (XSU, XUA, XBA, XBB, XBC, XBD,
 *    XAD, XTS, XXX) and precious metals (XAG, XAU, XPD, XPT) plus
 *    the IMF's SDR (XDR) — not fiat money;
 *  - historic codes (ANG, BGN, HRK, SLL, ZWL, …) — replaced by
 *    XCG, EUR, EUR, SLE and ZWG respectively.
 * Of the 154, the live source (er-api) returns rates for 152; the two
 * it does not cover, KPW and SVC, have fixed fallback rates below
 * (SVC is pegged 8.75/USD; KPW uses the official ~900/USD rate).
 *
 * Rates are LIVE by default: the app fetches them on load from
 * https://open.er-api.com/v6/latest/USD (fallback:
 * https://api.frankfurter.app/latest?from=USD), caches them in
 * localStorage, and refreshes at most once per hour — see
 * src/state/rates.tsx. The fixed table below is only the OFFLINE
 * fallback for the 15 currencies it lists; any other currency with
 * no live or cached rate is displayed in USD (see formatCurrency)
 * until its first successful fetch, never as NaN or a crash.
 */
export type CurrencyCode =
  | 'AED' | 'AFN' | 'ALL' | 'AMD' | 'AOA' | 'ARS' | 'AUD' | 'AWG'
  | 'AZN' | 'BAM' | 'BBD' | 'BDT' | 'BHD' | 'BIF' | 'BMD' | 'BND'
  | 'BOB' | 'BRL' | 'BSD' | 'BTN' | 'BWP' | 'BYN' | 'BZD' | 'CAD'
  | 'CDF' | 'CHF' | 'CLP' | 'CNY' | 'COP' | 'CRC' | 'CUP' | 'CVE'
  | 'CZK' | 'DJF' | 'DKK' | 'DOP' | 'DZD' | 'EGP' | 'ERN' | 'ETB'
  | 'EUR' | 'FJD' | 'FKP' | 'GBP' | 'GEL' | 'GHS' | 'GIP' | 'GMD'
  | 'GNF' | 'GTQ' | 'GYD' | 'HKD' | 'HNL' | 'HTG' | 'HUF' | 'IDR'
  | 'ILS' | 'INR' | 'IQD' | 'IRR' | 'ISK' | 'JMD' | 'JOD' | 'JPY'
  | 'KES' | 'KGS' | 'KHR' | 'KMF' | 'KPW' | 'KRW' | 'KWD' | 'KYD'
  | 'KZT' | 'LAK' | 'LBP' | 'LKR' | 'LRD' | 'LSL' | 'LYD' | 'MAD'
  | 'MDL' | 'MGA' | 'MKD' | 'MMK' | 'MNT' | 'MOP' | 'MRU' | 'MUR'
  | 'MVR' | 'MWK' | 'MXN' | 'MYR' | 'MZN' | 'NAD' | 'NGN' | 'NIO'
  | 'NOK' | 'NPR' | 'NZD' | 'OMR' | 'PAB' | 'PEN' | 'PGK' | 'PHP'
  | 'PKR' | 'PLN' | 'PYG' | 'QAR' | 'RON' | 'RSD' | 'RUB' | 'RWF'
  | 'SAR' | 'SBD' | 'SCR' | 'SDG' | 'SEK' | 'SGD' | 'SHP' | 'SLE'
  | 'SOS' | 'SRD' | 'SSP' | 'STN' | 'SVC' | 'SYP' | 'SZL' | 'THB'
  | 'TJS' | 'TMT' | 'TND' | 'TOP' | 'TRY' | 'TTD' | 'TWD' | 'TZS'
  | 'UAH' | 'UGX' | 'USD' | 'UYU' | 'UZS' | 'VES' | 'VND' | 'VUV'
  | 'WST' | 'XAF' | 'XCD' | 'XCG' | 'XOF' | 'XPF' | 'YER' | 'ZAR'
  | 'ZMW' | 'ZWG'

export interface CurrencyInfo {
  code: CurrencyCode
  label: string
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'AED', label: 'United Arab Emirates dirham' },
  { code: 'AFN', label: 'Afghan afghani' },
  { code: 'ALL', label: 'Albanian lek' },
  { code: 'AMD', label: 'Armenian dram' },
  { code: 'AOA', label: 'Angolan kwanza' },
  { code: 'ARS', label: 'Argentine peso' },
  { code: 'AUD', label: 'Australian dollar' },
  { code: 'AWG', label: 'Aruban florin' },
  { code: 'AZN', label: 'Azerbaijani manat' },
  { code: 'BAM', label: 'Bosnia and Herzegovina convertible mark' },
  { code: 'BBD', label: 'Barbados dollar' },
  { code: 'BDT', label: 'Bangladeshi taka' },
  { code: 'BHD', label: 'Bahraini dinar' },
  { code: 'BIF', label: 'Burundian franc' },
  { code: 'BMD', label: 'Bermudian dollar' },
  { code: 'BND', label: 'Brunei dollar' },
  { code: 'BOB', label: 'Boliviano' },
  { code: 'BRL', label: 'Brazilian real' },
  { code: 'BSD', label: 'Bahamian dollar' },
  { code: 'BTN', label: 'Bhutanese ngultrum' },
  { code: 'BWP', label: 'Botswana pula' },
  { code: 'BYN', label: 'Belarusian rubel' },
  { code: 'BZD', label: 'Belize dollar' },
  { code: 'CAD', label: 'Canadian dollar' },
  { code: 'CDF', label: 'Congolese franc' },
  { code: 'CHF', label: 'Swiss franc' },
  { code: 'CLP', label: 'Chilean peso' },
  { code: 'CNY', label: 'Chinese yuan' },
  { code: 'COP', label: 'Colombian peso' },
  { code: 'CRC', label: 'Costa Rican colon' },
  { code: 'CUP', label: 'Cuban peso' },
  { code: 'CVE', label: 'Cape Verdean escudo' },
  { code: 'CZK', label: 'Czech koruna' },
  { code: 'DJF', label: 'Djiboutian franc' },
  { code: 'DKK', label: 'Danish krone' },
  { code: 'DOP', label: 'Dominican peso' },
  { code: 'DZD', label: 'Algerian dinar' },
  { code: 'EGP', label: 'Egyptian pound' },
  { code: 'ERN', label: 'Eritrean nakfa' },
  { code: 'ETB', label: 'Ethiopian birr' },
  { code: 'EUR', label: 'Euro' },
  { code: 'FJD', label: 'Fijian dollar' },
  { code: 'FKP', label: 'Falkland Islands pound' },
  { code: 'GBP', label: 'Pound sterling' },
  { code: 'GEL', label: 'Georgian lari' },
  { code: 'GHS', label: 'Ghanaian cedi' },
  { code: 'GIP', label: 'Gibraltar pound' },
  { code: 'GMD', label: 'Gambian dalasi' },
  { code: 'GNF', label: 'Guinean franc' },
  { code: 'GTQ', label: 'Guatemalan quetzal' },
  { code: 'GYD', label: 'Guyanese dollar' },
  { code: 'HKD', label: 'Hong Kong dollar' },
  { code: 'HNL', label: 'Honduran lempira' },
  { code: 'HTG', label: 'Haitian gourde' },
  { code: 'HUF', label: 'Hungarian forint' },
  { code: 'IDR', label: 'Indonesian rupiah' },
  { code: 'ILS', label: 'Israeli new shekel' },
  { code: 'INR', label: 'Indian rupee' },
  { code: 'IQD', label: 'Iraqi dinar' },
  { code: 'IRR', label: 'Iranian rial' },
  { code: 'ISK', label: 'Icelandic króna' },
  { code: 'JMD', label: 'Jamaican dollar' },
  { code: 'JOD', label: 'Jordanian dinar' },
  { code: 'JPY', label: 'Japanese yen' },
  { code: 'KES', label: 'Kenyan shilling' },
  { code: 'KGS', label: 'Kyrgyzstani som' },
  { code: 'KHR', label: 'Cambodian riel' },
  { code: 'KMF', label: 'Comoro franc' },
  { code: 'KPW', label: 'North Korean won' },
  { code: 'KRW', label: 'South Korean won' },
  { code: 'KWD', label: 'Kuwaiti dinar' },
  { code: 'KYD', label: 'Cayman Islands dollar' },
  { code: 'KZT', label: 'Kazakhstani tenge' },
  { code: 'LAK', label: 'Lao kip' },
  { code: 'LBP', label: 'Lebanese pound' },
  { code: 'LKR', label: 'Sri Lankan rupee' },
  { code: 'LRD', label: 'Liberian dollar' },
  { code: 'LSL', label: 'Lesotho loti' },
  { code: 'LYD', label: 'Libyan dinar' },
  { code: 'MAD', label: 'Moroccan dirham' },
  { code: 'MDL', label: 'Moldovan leu' },
  { code: 'MGA', label: 'Malagasy ariary' },
  { code: 'MKD', label: 'Macedonian denar' },
  { code: 'MMK', label: 'Myanmar kyat' },
  { code: 'MNT', label: 'Mongolian tögrög' },
  { code: 'MOP', label: 'Macanese pataca' },
  { code: 'MRU', label: 'Mauritanian ouguiya' },
  { code: 'MUR', label: 'Mauritian rupee' },
  { code: 'MVR', label: 'Maldivian rufiyaa' },
  { code: 'MWK', label: 'Malawian kwacha' },
  { code: 'MXN', label: 'Mexican peso' },
  { code: 'MYR', label: 'Malaysian ringgit' },
  { code: 'MZN', label: 'Mozambican metical' },
  { code: 'NAD', label: 'Namibian dollar' },
  { code: 'NGN', label: 'Nigerian naira' },
  { code: 'NIO', label: 'Nicaraguan córdoba' },
  { code: 'NOK', label: 'Norwegian krone' },
  { code: 'NPR', label: 'Nepalese rupee' },
  { code: 'NZD', label: 'New Zealand dollar' },
  { code: 'OMR', label: 'Omani rial' },
  { code: 'PAB', label: 'Panamanian balboa' },
  { code: 'PEN', label: 'Peruvian sol' },
  { code: 'PGK', label: 'Papua New Guinean kina' },
  { code: 'PHP', label: 'Philippine peso' },
  { code: 'PKR', label: 'Pakistani rupee' },
  { code: 'PLN', label: 'Polish złoty' },
  { code: 'PYG', label: 'Paraguayan guaraní' },
  { code: 'QAR', label: 'Qatari riyal' },
  { code: 'RON', label: 'Romanian leu' },
  { code: 'RSD', label: 'Serbian dinar' },
  { code: 'RUB', label: 'Russian ruble' },
  { code: 'RWF', label: 'Rwandan franc' },
  { code: 'SAR', label: 'Saudi riyal' },
  { code: 'SBD', label: 'Solomon Islands dollar' },
  { code: 'SCR', label: 'Seychelles rupee' },
  { code: 'SDG', label: 'Sudanese pound' },
  { code: 'SEK', label: 'Swedish krona' },
  { code: 'SGD', label: 'Singapore dollar' },
  { code: 'SHP', label: 'Saint Helena pound' },
  { code: 'SLE', label: 'Sierra Leonean leone' },
  { code: 'SOS', label: 'Somali shilling' },
  { code: 'SRD', label: 'Surinamese dollar' },
  { code: 'SSP', label: 'South Sudanese pound' },
  { code: 'STN', label: 'São Tomé and Príncipe dobra' },
  { code: 'SVC', label: 'Salvadoran colón' },
  { code: 'SYP', label: 'Syrian pound' },
  { code: 'SZL', label: 'Swazi lilangeni' },
  { code: 'THB', label: 'Thai baht' },
  { code: 'TJS', label: 'Tajikistani somoni' },
  { code: 'TMT', label: 'Turkmenistani manat' },
  { code: 'TND', label: 'Tunisian dinar' },
  { code: 'TOP', label: 'Tongan paʻanga' },
  { code: 'TRY', label: 'Turkish lira' },
  { code: 'TTD', label: 'Trinidad and Tobago dollar' },
  { code: 'TWD', label: 'New Taiwan dollar' },
  { code: 'TZS', label: 'Tanzanian shilling' },
  { code: 'UAH', label: 'Ukrainian hryvnia' },
  { code: 'UGX', label: 'Ugandan shilling' },
  { code: 'USD', label: 'United States dollar' },
  { code: 'UYU', label: 'Uruguayan peso' },
  { code: 'UZS', label: 'Uzbekistani sum' },
  { code: 'VES', label: 'Venezuelan bolívar soberano' },
  { code: 'VND', label: 'Vietnamese đồng' },
  { code: 'VUV', label: 'Vanuatu vatu' },
  { code: 'WST', label: 'Samoan tala' },
  { code: 'XAF', label: 'Central African CFA franc' },
  { code: 'XCD', label: 'East Caribbean dollar' },
  { code: 'XCG', label: 'Caribbean guilder' },
  { code: 'XOF', label: 'West African CFA franc' },
  { code: 'XPF', label: 'CFP franc (franc Pacifique)' },
  { code: 'YER', label: 'Yemeni rial' },
  { code: 'ZAR', label: 'South African rand' },
  { code: 'ZMW', label: 'Zambian kwacha' },
  { code: 'ZWG', label: 'Zimbabwe Gold' },
]

export const DEFAULT_CURRENCY: CurrencyCode = 'USD'

/**
 * Fixed fallback rates (units per 1 USD) — used ONLY when live rates
 * are unavailable and there is no cached rate. Covers the original
 * 15 currencies plus the two the live source never returns: SVC is
 * hard-pegged to the US dollar at 8.75, and KPW uses the official
 * ~900/USD rate (no live source covers it). Every other currency
 * without a live/cached rate is shown in USD (hasRate() == false).
 */
const FIXED_RATES: Partial<Record<CurrencyCode, number>> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  PKR: 278,
  INR: 83.5,
  AED: 3.67,
  CAD: 1.36,
  AUD: 1.52,
  JPY: 149,
  CNY: 7.2,
  SAR: 3.75,
  TRY: 32.5,
  BDT: 110,
  NGN: 1500,
  KES: 129,
  SVC: 8.75,
  KPW: 900,
}

/** Live rates fetched at runtime (see src/state/rates.tsx). Null = not loaded yet. */
let liveRates: Partial<Record<CurrencyCode, number>> | null = null

export function setLiveRates(rates: Partial<Record<CurrencyCode, number>> | null): void {
  if (!rates || typeof rates !== 'object') { liveRates = null; return }
  // Only finite, positive, known-code rates are kept: a live payload
  // with 1e999 parses to Infinity, and Infinity used to reach the UI
  // as "€∞" through rateFor.
  const clean: Partial<Record<CurrencyCode, number>> = {}
  for (const code of CURRENCIES.map((c) => c.code)) {
    const v = (rates as Record<string, unknown>)[code]
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1e7) clean[code] = v
  }
  liveRates = clean
}

export function getLiveRates(): Partial<Record<CurrencyCode, number>> | null {
  return liveRates
}

/** Does `code` have any usable rate right now (live, cached or fixed)? */
export function hasRate(code: CurrencyCode): boolean {
  const live = liveRates?.[code]
  if (typeof live === 'number' && Number.isFinite(live) && live > 0) return true
  const fixed = FIXED_RATES[code]
  return typeof fixed === 'number' && Number.isFinite(fixed) && fixed > 0
}

export function rateFor(code: CurrencyCode): number {
  const live = liveRates?.[code]
  if (typeof live === 'number' && Number.isFinite(live) && live > 0) return live
  const fixed = FIXED_RATES[code]
  if (typeof fixed === 'number' && Number.isFinite(fixed) && fixed > 0) return fixed
  return 1
}

/** Convert an amount stored in USD to the display currency. */
export function convertFromUsd(amountUsd: number, code: CurrencyCode): number {
  if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd)) return 0
  return amountUsd * rateFor(code)
}

/** Is `code` one of the supported currency codes? */
export function isSupportedCurrency(code: unknown): code is CurrencyCode {
  return typeof code === 'string' && CURRENCIES.some((c) => c.code === code)
}

/**
 * Format a USD amount in the given currency, with the correct symbol,
 * code and locale formatting (Intl.NumberFormat). Zero-decimal
 * currencies such as JPY are handled by Intl automatically, as are
 * three-decimal ones such as KWD.
 * Unknown codes fall back to USD and non-finite amounts to $0.00,
 * so a corrupt saved currency can never throw (Intl throws RangeError
 * for invalid codes and TypeError for undefined). A supported currency
 * with no rate yet (never fetched, nothing cached, no fixed rate)
 * is also shown in USD rather than at a meaningless 1:1 rate.
 */
export function formatCurrency(amountUsd: number, code: CurrencyCode): string {
  const supported: CurrencyCode = isSupportedCurrency(code) ? code : 'USD'
  // No rate for this currency yet: show the honest USD amount.
  const safeCode: CurrencyCode = hasRate(supported) ? supported : 'USD'
  let safeAmount = typeof amountUsd === 'number' && Number.isFinite(amountUsd) ? amountUsd : 0
  if (safeAmount === 0) safeAmount = 0 // normalise -0 so it never renders "-$0.00"
  let converted = convertFromUsd(safeAmount, safeCode)
  if (!Number.isFinite(converted)) converted = safeAmount // defensive: never format Infinity
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: safeCode,
  }).format(converted)
}
