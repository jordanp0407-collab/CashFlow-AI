import { useMemo, useState } from 'react';
import { Bookmark, GitCompareArrows, Search, Trash2 } from 'lucide-react';
import { useApp } from '../state';
import { OpportunityCard } from '../components/OpportunityCard';
import { ConfirmDialog, EmptyState, PageHeader } from '../components/ui';
import { SORT_OPTIONS, sortIdeas } from '../lib/scoring';

export function Saved() {
  const { ideas, savedIds, removeSaved, navigate, toast, preferences } = useApp();
  const [sort, setSort] = useState('score');
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const saved = useMemo(() => sortIdeas(ideas.filter((i) => savedIds.includes(i.id)), sort, preferences.weights), [ideas, savedIds, sort, preferences.weights]);

  async function clearAll() {
    setBusy(true);
    try { await Promise.all(savedIds.map((id) => removeSaved(id))); toast('All saved ideas removed.'); setConfirmClear(false); }
    catch { toast('Could not clear all saved ideas. Try again.', 'error'); } finally { setBusy(false); }
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Saved Ideas" title="Your shortlist" subtitle="Ideas you bookmarked. They stay in your account across refreshes and devices. Remove items you no longer want to review." actions={<><select className="compact-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort saved ideas">{SORT_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>{saved.length > 0 && <button type="button" className="btn btn-secondary" onClick={() => setConfirmClear(true)}><Trash2 size={15} />Clear all saved</button>}</>} />
      {saved.length === 0 ? <EmptyState icon={<Bookmark size={24} />} title="No saved ideas yet" text="Use “Save Idea” on any opportunity card, profile or ranking row. Your shortlist makes comparing and planning easier." action={<><button type="button" className="btn btn-primary" onClick={() => navigate('/finder')}><Search size={15} />Browse opportunities</button><button type="button" className="btn btn-secondary" onClick={() => navigate('/top')}><GitCompareArrows size={15} />See top ranked</button></>} /> : <>
        <div className="section-head"><div><h2>{saved.length} saved {saved.length === 1 ? 'idea' : 'ideas'}</h2><p className="muted">Use Compare to view up to five side by side.</p></div></div>
        <div className="opp-grid">{saved.map((idea) => <OpportunityCard key={idea.id} idea={idea} compact />)}</div>
      </>}
      {confirmClear && <ConfirmDialog title="Clear all saved ideas?" message="This removes every idea from your saved list. It does not delete the ideas or any projects or plans built from them." confirmLabel="Clear saved list" onConfirm={() => void clearAll()} onClose={() => setConfirmClear(false)} busy={busy} />}
    </div>
  );
}
