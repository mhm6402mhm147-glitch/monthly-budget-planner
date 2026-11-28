import { useSyncExternalStore } from 'react';

const key = 'planner-public-rate-network-consent';
let policy: 'ask' | 'allow' | 'deny' = 'ask';
try {
  const saved = localStorage.getItem(key);
  if (saved === 'allow' || saved === 'deny') policy = saved;
} catch { /* settings can still apply to this session */ }
const listeners = new Set<() => void>();
export const networkAllowed = () => policy === 'allow';
export function chooseNetwork(allow: boolean) {
  policy = allow ? 'allow' : 'deny';
  try { localStorage.setItem(key, policy); } catch { /* session-only decision */ }
  listeners.forEach(fn => fn());
}
export const useNetworkPolicy = () => useSyncExternalStore(fn => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}, () => policy);
