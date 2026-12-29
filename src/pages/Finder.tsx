import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Filter, RotateCcw, Save, Search, Sparkles, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../state';
import { OpportunityCard } from '../components/OpportunityCard';
import { Badge, EmptyState, InfoNote, PageHeader } from '../components/ui';
import {
  AUTOMATION_OPTIONS, BUDGET_OPTIONS, BUSINESS_TYPE_OPTIONS, DEFAULT_FILTERS, FEATURE_FILTERS, LAUNCH_OPTIONS, OVERHEAD_OPTIONS, OWNER_HOURS_OPTIONS, PROFIT_OPTIONS, REVENUE_OPTIONS, RISK_OPTIONS, SKILL_OPTIONS, filterIdeas, parseNaturalLanguage, type FilterState,
} from '../lib/filters';
import { SORT_OPTIONS, sortIdeas } from '../lib/scoring';

export function Finder() {
  const { ideas, preferences, savePreferences, toast } = useApp();
  const saved = preferences.savedFilters?.filters as FilterState | undefined;
  const [draft, setDraft] = useState<FilterState>({ ...DEFAULT_FILTERS, ...(saved ?? {}) });
  const [applied, setApplied] = useState<FilterState>({ ...DEFAULT_FILTERS, ...(saved ?? {}) });
  const [showFilters, setShowFilters] = useState(true);
  const [visible, setVisible] = useState(9);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setVisible(9); }, [applied]);

  const set = (patch: Partial<FilterState>) => setDraft((prev) => ({ ...prev, ...patch }));
  const toggleFeature = (key: string) => set({ features: draft.features.includes(key) ? draft.features.filter((f) => f !== key) : [...draft.features, key] });

  const results = useMemo(() => {
    const filtered = filterIdeas(ideas, applied, preferences.weights);
    return sortIdeas(filtered, applied.sort, preferences.weights);
  }, [ideas, applied, preferences.weights]);

  const parsedHint = useMemo(() => parseNaturalLanguage(draft.query || ''), [draft.query]);
  const activeCount = useMemo(() => {
    let n = 0;
    if (applied.budgetKey !== 'any') n++;
    if (applied.overheadKey !== 'any') n++;
    if (applied.revenueTarget) n++;
    if (applied.profitTarget) n++;
    if (applied.businessType !== 'All business types') n++;
    if (applied.automationLevel !== 'Any automation') n++;
    if (applied.ownerHoursKey !== 'any') n++;
    if (applied.risk !== 'Any risk') n++;
    if (applied.skill !== 'Any skill level') n++;
    if (applied.launchKey !== 'any') n++;
    n += applied.features.length;
    return n;
  }, [applied]);

  async function findMatches() {
    const next = { ...draft };
    setApplied(next);
    setSaving(true);
    const ok = await savePreferences({ savedFilters: { filters: next, savedAt: new Date().toISOString() } });
    setSaving(false);
    if (ok) toast(`Filters saved. ${filterIdeas(ideas, next, preferences.weights).length} matching opportunities found.`);
  }
  async function reset() {
    const next = { ...DEFAULT_FILTERS };
    setDraft(next); setApplied(next);
    const ok = await savePreferences({ savedFilters: null });
    if (ok) toast('Filters cleared.', 'info');
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Business Opportunity Finder" title="Find a business that fits your life" subtitle="Search by natural language or use 30+ filters. Every result comes from the opportunity database: curated models plus ideas you generated." actions={<Badge tone="blue"><SlidersHorizontal size={13} />{activeCount} active filters</Badge>} />

      <section className="card finder-search-card">
        <label className="field"><span className="search-label"><Search size={15} />Describe what you want</span>
          <div className="search-bar"><input value={draft.query} onChange={(e) => set({ query: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') findMatches(); }} placeholder="Example: online recurring revenue businesses under $1,000 I can run with AI in under 10 hours per week" /><button type="button" className="btn btn-primary" onClick={findMatches} disabled={saving}><Search size={16} />Find Matching Business Opportunities</button></div>
        </label>
        <div className="finder-hint-row">
          <span className="small muted">Natural language search uses keyword matching and detects phrases such as “under $1,000”. It does not call an AI model. {parsedHint.startupMax !== undefined && <Badge tone="emerald">Detected startup budget ≤ ${parsedHint.startupMax.toLocaleString()}</Badge>} {parsedHint.overheadMax !== undefined && <Badge tone="emerald">Detected overhead ≤ ${parsedHint.overheadMax.toLocaleString()}</Badge>}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowFilters((v) => !v)}><Filter size={14} />{showFilters ? 'Hide filters' : 'Show filters'}</button>
        </div>
        <div className="quick-searches">
          <span className="small muted">Try:</span>
          {['AI receptionist under $1,000 recurring', 'digital products no inventory', 'B2B agency remote under 10 hours', 'local service under $1,000'].map((q) => <button type="button" key={q} className="chip chip-sm" onClick={() => { const next = { ...draft, query: q }; setDraft(next); setApplied(next); }}>{q}</button>)}
        </div>
      </section>

      {showFilters && (
        <section className="card filter-panel">
          <div className="filter-head"><div><h3><SlidersHorizontal size={17} />Filters</h3><p className="muted small">Results update when you press “Find Matching Business Opportunities”. Your filter choices are saved to your account.</p></div><button type="button" className="btn btn-ghost btn-sm" onClick={reset}><RotateCcw size={14} />Reset</button></div>
          <div className="filter-grid">
            <label className="field"><span>Startup budget</span><select value={draft.budgetKey} onChange={(e) => set({ budgetKey: e.target.value })}>{BUDGET_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
            {draft.budgetKey === 'custom' && <div className="field-pair"><label className="field"><span>Min ($)</span><input type="number" min={0} step={50} value={draft.budgetMin} onChange={(e) => set({ budgetMin: Math.max(0, Number(e.target.value)) })} /></label><label className="field"><span>Max ($)</span><input type="number" min={0} step={50} value={draft.budgetMax ?? ''} placeholder="No limit" onChange={(e) => set({ budgetMax: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} /></label></div>}
            <label className="field"><span>Monthly operating expenses</span><select value={draft.overheadKey} onChange={(e) => set({ overheadKey: e.target.value })}>{OVERHEAD_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
            {draft.overheadKey === 'custom' && <label className="field"><span>Max monthly overhead ($)</span><input type="number" min={0} step={25} value={draft.overheadCustom} onChange={(e) => set({ overheadCustom: Math.max(0, Number(e.target.value)) })} /></label>}
            <label className="field"><span>Monthly revenue target</span><select value={draft.revenueTarget} onChange={(e) => set({ revenueTarget: e.target.value })}><option value="">Any revenue potential</option>{REVENUE_OPTIONS.map((o) => <option key={o} value={o}>{o === '100000' ? '$100,000+' : `$${Number(o).toLocaleString()}`}</option>)}<option value="custom">Custom target</option></select></label>
            {draft.revenueTarget === 'custom' && <label className="field"><span>Custom revenue target ($/mo)</span><input type="number" min={0} step={500} value={draft.revenueCustom} onChange={(e) => set({ revenueCustom: Math.max(0, Number(e.target.value)) })} /></label>}
            <label className="field"><span>Monthly net profit target</span><select value={draft.profitTarget} onChange={(e) => set({ profitTarget: e.target.value })}><option value="">Any profit potential</option>{PROFIT_OPTIONS.map((o) => <option key={o} value={o}>{o === '100000' ? '$100,000+' : `$${Number(o).toLocaleString()}`}</option>)}<option value="custom">Custom target</option></select></label>
            {draft.profitTarget === 'custom' && <label className="field"><span>Custom profit target ($/mo)</span><input type="number" min={0} step={500} value={draft.profitCustom} onChange={(e) => set({ profitCustom: Math.max(0, Number(e.target.value)) })} /></label>}
            <label className="field"><span>Business type</span><select value={draft.businessType} onChange={(e) => set({ businessType: e.target.value })}>{BUSINESS_TYPE_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label className="field"><span>Automation level</span><select value={draft.automationLevel} onChange={(e) => set({ automationLevel: e.target.value })}>{AUTOMATION_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label className="field"><span>Owner time commitment</span><select value={draft.ownerHoursKey} onChange={(e) => set({ ownerHoursKey: e.target.value })}>{OWNER_HOURS_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
            {draft.ownerHoursKey === 'custom' && <label className="field"><span>Max owner hours per week</span><input type="number" min={0} step={1} value={draft.ownerHoursCustom} onChange={(e) => set({ ownerHoursCustom: Math.max(0, Number(e.target.value)) })} /></label>}
            <label className="field"><span>Business risk</span><select value={draft.risk} onChange={(e) => set({ risk: e.target.value })}>{RISK_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label className="field"><span>Skill level</span><select value={draft.skill} onChange={(e) => set({ skill: e.target.value })}>{SKILL_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label className="field"><span>Time to launch</span><select value={draft.launchKey} onChange={(e) => set({ launchKey: e.target.value })}>{LAUNCH_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
            <label className="field"><span>Sort results</span><select value={draft.sort} onChange={(e) => set({ sort: e.target.value })}>{SORT_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
          </div>
          <div className="filter-features">
            <div className="filter-features-head"><strong>Additional filters</strong><span className="small muted">Select all that must be true</span>{draft.features.length > 0 && <button type="button" className="link-btn" onClick={() => set({ features: [] })}>Clear selected ({draft.features.length})</button>}</div>
            <div className="chip-grid">{FEATURE_FILTERS.map((f) => <button type="button" key={f.key} className={`chip ${draft.features.includes(f.key) ? 'selected' : ''}`} onClick={() => toggleFeature(f.key)}>{draft.features.includes(f.key) && <X size={12} />}{f.label}</button>)}</div>
          </div>
          <div className="filter-foot"><button type="button" className="btn btn-secondary" onClick={findMatches} disabled={saving}><Save size={15} />Save filters & find matches</button><button type="button" className="btn btn-primary" onClick={findMatches} disabled={saving}>{saving ? <span className="spinner spinner-sm" /> : <Search size={16} />}Find Matching Business Opportunities</button></div>
        </section>
      )}

      <div className="section-head"><div><h2>{results.length} matching {results.length === 1 ? 'opportunity' : 'opportunities'}</h2><p className="muted">Showing {Math.min(visible, results.length)} of {results.length}. Sorted by: {SORT_OPTIONS.find((o) => o.key === applied.sort)?.label}.</p></div><Badge tone="neutral">{ideas.length} total in database</Badge></div>
      {results.length === 0 ? <EmptyState icon={<Search size={24} />} title="No businesses match these filters" text="Your filters may be too strict. Try a higher budget or profit target, or clear a few feature filters. Profit targets compare with the high end of each modeled range." action={<button type="button" className="btn btn-secondary" onClick={reset}><RotateCcw size={15} />Reset filters</button>} /> : <>
        <div className="opp-grid">{results.slice(0, visible).map((idea) => <OpportunityCard key={idea.id} idea={idea} compact />)}</div>
        {visible < results.length && <div className="center-row"><button type="button" className="btn btn-secondary" onClick={() => setVisible((v) => v + 9)}>Show more opportunities ({results.length - visible} remaining)</button></div>}
      </>}
      <InfoNote tone="info"><strong>How filters read the data:</strong> revenue and profit targets compare with the <em>high end</em> of each modeled monthly range. Overhead filters compare with fixed monthly overhead. Owner time is estimated weekly hours after establishment. All figures are planning estimates. <Bookmark size={13} /> Save any idea to keep it in your workspace.</InfoNote>
    </div>
  );
}
