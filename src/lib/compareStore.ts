const KEY = 'cf_compare_ids';
const EVENT = 'cf-compare-change';

export function getCompareIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string').slice(0, 5) : [];
  } catch { return []; }
}

export function setCompareIds(ids: string[]) {
  localStorage.setItem(KEY, JSON.stringify([...new Set(ids)].slice(0, 5)));
  window.dispatchEvent(new Event(EVENT));
}

export function addCompareId(id: string): { ok: boolean; ids: string[]; reason?: string } {
  const ids = getCompareIds();
  if (ids.includes(id)) return { ok: true, ids };
  if (ids.length >= 5) return { ok: false, ids, reason: 'You can compare up to five businesses. Remove one first.' };
  const next = [...ids, id];
  setCompareIds(next);
  return { ok: true, ids: next };
}

export function removeCompareId(id: string) { setCompareIds(getCompareIds().filter((x) => x !== id)); }
export function onCompareChange(handler: () => void) { window.addEventListener(EVENT, handler); return () => window.removeEventListener(EVENT, handler); }
