import coverage from '../data/taxCoverage.json';

const snapshot = coverage.brazil2026;
export type BrazilRegime = keyof typeof snapshot.federal;
export type BrazilState = { name: string; abbreviation: string; icmsBps: number; note?: string };
export const brazilStates = snapshot.states as BrazilState[];
export const brazilSnapshot = snapshot;

const amountAt = (base: number, bps: number) => Number((BigInt(base) * BigInt(bps) + 5000n) / 10000n);

// Tax-inclusive purchase price (minor units). PIS/COFINS base excludes
// ICMS/ISS and separately charged IPI. Returns undefined when invalid.
export function estimateBrazilTax(price: number, localBps: number, regime: BrazilRegime, ipi = 0) {
  const { pisBps, cofinsBps } = snapshot.federal[regime];
  const local = amountAt(price, localBps);
  const federalBase = price - local - ipi;
  if (federalBase < 0) return undefined;
  const pis = amountAt(federalBase, pisBps);
  const cofins = amountAt(federalBase, cofinsBps);
  if (pis + cofins > federalBase) return undefined;
  return { local, ipi, pis, cofins, total: local + ipi + pis + cofins };
}
