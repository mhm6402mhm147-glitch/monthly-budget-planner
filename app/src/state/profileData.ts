import type { PlannerState } from '../types';
import type { Currency } from '../utils/currency';
import catalogData from '../data/presets.json';

export const catalog = catalogData;
export type ProfileType = keyof typeof catalog.types;
export type Jurisdiction = { name: string; authority: string; url: string; sections: string[]; regions?: string; feed?: string; euVat?: string; sourceRules?: Array<{ label: string; url: string; pattern: string; regions?: string[] }> };
export const countries: Record<string, Jurisdiction> = catalog.tax;
export const profileTypes = Object.keys(catalog.types) as ProfileType[];
export type PresetRow = { id: string; title: string; date: string; amount: number; status: string; notes: string };
export type ColorSet = { primary: string; accent: string; background: string; sections: Record<string, string>; scheme?: string };
export type Profile = {
  id: string; name: string; type: ProfileType; country: string; region: string;
  colors: ColorSet; records: Record<string, PresetRow[]>; data: PlannerState;
};
export type Workspace = { format: 'budget-profiles-v2'; active: string; profiles: Profile[]; onboarded: boolean };
export const defaultColors = (): ColorSet => ({ primary: '#0f4c5c', accent: '#e9c46a', background: '#f4f7f6', sections: {} });
export const uid = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
export const hex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export type NewProfile = { name: string; type: ProfileType; country: string; region: string; currency: Currency; demo?: boolean };

export function sections(profile: Profile) {
  const thematic = catalog.types[profile.type].map(label => ({ id: 'theme/' + label, label, group: profile.type }));
  const law = countries[profile.country];
  const tax = (law?.sections ?? ['Tax filing calendar', 'Payment records']).map(label => ({
    id: 'tax/' + profile.country + '/' + label, label, group: 'Tax and accountancy',
  }));
  if (profile.region) {
    for (const label of ['Regional tax and filings', 'Local rates and evidence']) {
      tax.push({ id: 'regional/' + profile.country + '/' + profile.region + '/' + label, label, group: profile.region });
    }
  }
  const known = new Set([...thematic, ...tax].map(section => section.id));
  const archived = Object.keys(profile.records).filter(id => profile.records[id].length > 0 && !known.has(id))
    .map(id => ({ id, label: id.split('/').at(-1) ?? id, group: 'Previous presets' }));
  return [...thematic, ...tax, ...archived];
}
