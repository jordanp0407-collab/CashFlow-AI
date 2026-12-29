import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, GitCompareArrows, RefreshCw, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useApp } from '../state';
import type { Idea } from '../types';
import { getCompareIds, removeCompareId, setCompareIds, onCompareChange } from '../lib/compareStore';
import { scoreIdea, scoreLabel, riskTone } from '../lib/scoring';
import { formatMoney, formatPct, projectFinance, summarizeFinance } from '../lib/finance';
import { api, errorMessage } from '../lib/api';
import { Badge, EmptyState, ErrorBanner, InfoNote, LoadingBlock, Markdown, PageHeader, ScoreRing, SourceBadge } from '../components/ui';

const PRIORITY_FIELDS = [
  { key: 'profit', label: 'Profit potential' }, { key: 'cost', label: 'Low startup cost' }, { key: 'automation', label: 'Automation' }, { key: 'recurring', label: 'Recurring revenue' },
  { key: 'scalability', label: 'Scalability' }, { key: 'owner', label: 'Low owner time' }, { key: 'risk', label: 'Low risk' }, { key: 'beginner', label: 'Beginner friendly' },
];
const DEFAULT_PRIORITIES: Record<string, number> = { profit: 5, cost: 4, automation: 4, recurring: 4, scalability: 3, owner: 4, risk: 3, beginner: 2 };
const PICK_LABELS: { key: string; label: string }[] = [
  { key: 'bestOverall', label: 'Best overall opportunity' }, { key: 'lowestCost', label: 'Lowest-cost opportunity' }, { key: 'highestProfit', label: 'Highest profit potential' },
  { key: 'bestRecurring', label: 'Best recurring revenue model' }, { key: 'bestAutomation', label: 'Best automation potential' }, { key: 'bestScalability', label: 'Best scalability' },
  { key: 'lowestOwner', label: 'Lowest owner involvement' }, { key: 'lowestRisk', label: 'Lowest risk' }, { key: 'bestBeginner', label: 'Best for beginners' },
];

interface MetricRow { key: string; label: string; value: (i: Idea) => number | null; format: (i: Idea) => string; better: 'high' | 'low'; hint?: string }

export function Compare() {
  const { ideas, preferences, navigate, toast, aiStatus } = useApp();
  const [ids, setIds] = useState<string[]>(getCompareIds());
  const [priorities, setPriorities] = useState<Record<string, number>>(DEFAULT_PRIORITIES);
  const [summary, setSummary] = useState<any>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [summaryStale, setSummaryStale] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => onCompareChange(() => { setIds(getCompareIds()); setSummary(null); setSummaryError(''); }), []);
  const selected = useMemo(() => ids.map((id) => ideas.find((i) => i.id === id)).filter(Boolean) as Idea[], [ids, ideas]);
  const available = useMemo(() => {
    const q = search.toLowerCase().trim();
    return ideas.filter((i) => !ids.includes(i.id) && (!q || `${i.name} ${i.category} ${i.description} ${i.targetCustomer}`.toLowerCase().includes(q))).sort((a, b) => scoreIdea(b, preferences.weights) - scoreIdea(a, preferences.weights)).slice(0, 12);
  }, [ideas, ids, search, preferences.weights]);
  const weights = preferences.weights;

  const rows: MetricRow[] = useMemo(() => [
    { key: 'score', label: 'Overall opportunity score', value: (i) => scoreIdea(i, weights), format: (i) => `${scoreIdea(i, weights)}/100`, better: 'high' },
    { key: 'startup', label: 'Startup cost', value: (i) => i.startupCost, format: (i) => formatMoney(i.startupCost), better: 'low' },
    { key: 'overhead', label: 'Monthly overhead', value: (i) => i.monthlyOverhead, format: (i) => formatMoney(i.monthlyOverhead), better: 'low' },
    { key: 'revenue', label: 'Monthly revenue potential', value: (i) => (i.revenueLow + i.revenueHigh) / 2, format: (i) => `${formatMoney(i.revenueLow)}–${formatMoney(i.revenueHigh)}`, better: 'high' },
    { key: 'profit', label: 'Monthly profit potential', value: (i) => (i.profitLow + i.profitHigh) / 2, format: (i) => `${formatMoney(i.profitLow)}–${formatMoney(i.profitHigh)}`, better: 'high' },
    { key: 'margin', label: 'Estimated profit margin', value: (i) => i.margin, format: (i) => formatPct(i.margin, 1), better: 'high' },
    { key: 'recurring', label: 'Recurring revenue potential', value: (i) => i.subScores.recurring, format: (i) => `${i.subScores.recurring}/100`, better: 'high' },
    { key: 'automation', label: 'Automation potential', value: (i) => i.automation, format: (i) => `${i.automation}/100`, better: 'high' },
    { key: 'leverage', label: 'Human leverage potential', value: (i) => i.subScores.leverage, format: (i) => `${i.subScores.leverage}/100`, better: 'high' },
    { key: 'scalability', label: 'Scalability', value: (i) => i.subScores.scalability, format: (i) => `${i.subScores.scalability}/100`, better: 'high' },
    { key: 'competition', label: 'Competitive advantage', value: (i) => i.subScores.competition, format: (i) => `${i.subScores.competition}/100 (${i.competitionLevel} competition)`, better: 'high' },
    { key: 'demand', label: 'Market demand (estimate)', value: (i) => i.subScores.demand, format: (i) => `${i.subScores.demand}/100 (estimate)`, better: 'high' },
    { key: 'risk', label: 'Risk level', value: (i) => (i.risk === 'Low' ? 3 : i.risk === 'Moderate' ? 2 : 1), format: (i) => `${i.risk} risk`, better: 'high' },
    { key: 'launch', label: 'Launch time', value: (i) => i.launchDays, format: (i) => `${i.launchDays} days`, better: 'low' },
    { key: 'ownerHours', label: 'Owner hours required', value: (i) => i.ownerHours, format: (i) => `${i.ownerHours} hrs/week`, better: 'low' },
    { key: 'breakeven', label: 'Break-even revenue', value: (i) => { const s = summarizeFinance(i.financeDefaults, projectFinance(i.financeDefaults, 12)); return s.breakEvenRevenue; }, format: (i) => { const s = summarizeFinance(i.financeDefaults, projectFinance(i.financeDefaults, 12)); return s.breakEvenRevenue !== null ? `${formatMoney(s.breakEvenRevenue)}/mo` : 'Not reached with current assumptions'; }, better: 'low', hint: 'Steady-state before tax, including owner pay at $0 in default assumptions.' },
    { key: 'recovery', label: 'Estimated investment recovery', value: (i) => { const s = summarizeFinance(i.financeDefaults, projectFinance(i.financeDefaults, 12)); return s.recoveryPeriodMonths; }, format: (i) => { const s = summarizeFinance(i.financeDefaults, projectFinance(i.financeDefaults, 12)); return s.recoveryPeriodMonths ? `Month ${s.recoveryPeriodMonths}` : 'Not within 36 months (base)'; }, better: 'low' },
  ], [weights]);

  const bestWorst = useMemo(() => {
    const out: Record<string, { best: string | null; worst: string | null }> = {};
    for (const r of rows) {
      const vals = selected.map((i) => ({ id: i.id, v: r.value(i) })).filter((x) => x.v !== null && x.v !== undefined) as { id: string; v: number }[];
      if (vals.length < 2) { out[r.key] = { best: null, worst: null }; continue; }
      const unique = new Set(vals.map((x) => x.v));
      if (unique.size < 2) { out[r.key] = { best: null, worst: null }; continue; }
      const sorted = [...vals].sort((a, b) => r.better === 'low' ? a.v - b.v : b.v - a.v);
      out[r.key] = { best: sorted[0].id, worst: sorted[sorted.length - 1].id };
    }
    return out;
  }, [rows, selected]);

  const fetchSummary = useCallback(async (forceRuleBased: boolean) => {
    if (ids.length < 2) return;
    setSummaryError('');
    if (forceRuleBased) setSummaryLoading(true); else setAiLoading(true);
    try {
      const res = await api.post('/api/ai/compare', { ideaIds: ids, priorities, forceRuleBased });
      setSummary(res.summary); setSummaryStale(false);
    } catch (err) {
      setSummaryError(errorMessage(err));
    } finally { setSummaryLoading(false); setAiLoading(false); }
  }, [ids, priorities]);

  useEffect(() => {
    if (ids.length >= 2) void fetchSummary(true);
    else setSummary(null);
  }, [ids.join(','), fetchSummary]);

  function add(id: string) {
    if (ids.length >= 5) { toast('You can compare up to five businesses. Remove one first.', 'error'); return; }
    setCompareIds([...ids, id]); setSummary(null);
  }
  function clearAll() { setCompareIds([]); setIds([]); setSummary(null); }
  function updatePriority(key: string, value: number) { setPriorities((p) => ({ ...p, [key]: value })); setSummaryStale(true); }

  return (
    <div className="page">
      <PageHeader eyebrow="Business Comparison" title="Compare up to five opportunities" subtitle="Strongest and weakest values are highlighted for each metric. Adjust your priorities to change the recommended business. Every figure is a modeled estimate." actions={<><button type="button" className="btn btn-secondary" onClick={() => setShowPicker((s) => !s)}><Search size={15} />Add business</button>{selected.length > 0 && <button type="button" className="btn btn-ghost" onClick={clearAll}><Trash2 size={15} />Clear</button>}</>} />

      {showPicker && <section className="card picker-card">
        <div className="card-head"><div><h3>Add a business to compare</h3><p className="muted small">{selected.length}/5 selected. Search by name, category, customer or description.</p></div><button type="button" className="icon-btn" onClick={() => setShowPicker(false)}><X size={18} /></button></div>
        <input className="picker-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search opportunities…" autoFocus />
        <div className="picker-list">{available.length === 0 ? <p className="muted small">No more matching businesses. Clear the search or remove a selected business.</p> : available.map((i) => <div key={i.id} className="picker-row"><div><strong>{i.name}</strong><div className="small muted">{i.category} · {formatMoney(i.startupCost)} startup · score {scoreIdea(i, weights)}</div></div><button type="button" className="btn btn-secondary btn-sm" onClick={() => add(i.id)} disabled={ids.length >= 5}>Add</button></div>)}</div>
      </section>}

      {selected.length === 0 ? <EmptyState icon={<GitCompareArrows size={26} />} title="No businesses selected" text="Add at least two opportunities. Use “Compare” on any opportunity card or add from the picker above." action={<button type="button" className="btn btn-primary" onClick={() => setShowPicker(true)}><Search size={15} />Choose businesses</button>} /> : <>
        <div className="compare-chips">{selected.map((i) => <div key={i.id} className="compare-chip"><span><strong>{i.name}</strong><small>{i.category}</small></span><button type="button" className="icon-btn icon-btn-sm" title="Remove from comparison" onClick={() => { removeCompareId(i.id); setSummary(null); }}><X size={14} /></button></div>)}</div>

        {selected.length < 2 ? <InfoNote tone="info">Add one more business to see highlights, rankings and the comparison summary.</InfoNote> : <>
          <section className="card table-card compare-table-card">
            <div className="card-head"><div><h3>Side-by-side metrics</h3><p className="muted small"><span className="legend-dot best" /> Best value in row <span className="legend-dot worst" /> Weakest value in row. Ties are not highlighted.</p></div></div>
            <div className="table-scroll">
              <table className="data-table compare-table">
                <thead><tr><th>Metric</th>{selected.map((i) => <th key={i.id}><button type="button" className="link-strong" onClick={() => navigate(`/idea/${i.id}`)}>{i.name}</button><div className="row-gap wrap" style={{ marginTop: 6 }}><SourceBadge source={i.source} /><Badge tone={riskTone(i.risk)}>{i.risk} risk</Badge></div></th>)}</tr></thead>
                <tbody>{rows.map((r) => <tr key={r.key}><td className="metric-name" title={r.hint}>{r.label}{r.hint && <div className="small muted">{r.hint}</div>}</td>{selected.map((i) => { const bw = bestWorst[r.key]; const cls = bw?.best === i.id ? 'cell-best' : bw?.worst === i.id ? 'cell-worst' : ''; return <td key={i.id} className={cls}>{r.key === 'score' ? <div className="table-score"><ScoreRing score={scoreIdea(i, weights)} size={40} stroke={4} /><span>{r.format(i)}</span></div> : <span>{r.format(i)}{cls === 'cell-best' && <CheckCircle2 size={13} className="text-emerald" style={{ marginLeft: 5, verticalAlign: -2 }} />}</span>}</td>; })}</tr>)}</tbody>
              </table>
            </div>
          </section>

          <div className="compare-lower-grid">
            <section className="card priorities-card">
              <div className="card-head"><div><h3>Your priorities</h3><p className="muted small">0 = not important, 10 = very important. “Recalculate recommendation” updates the weighted ranking and picks below with instant rule-based math.</p></div></div>
              <div className="priority-grid">{PRIORITY_FIELDS.map((f) => <label key={f.key} className="priority-row"><span>{f.label}</span><input type="range" min={0} max={10} step={1} value={priorities[f.key]} onChange={(e) => updatePriority(f.key, Number(e.target.value))} /><strong>{priorities[f.key]}</strong></label>)}</div>
              <div className="row-gap wrap" style={{ marginTop: 16 }}><button type="button" className="btn btn-primary" onClick={() => void fetchSummary(true)} disabled={summaryLoading}><RefreshCw size={15} />Recalculate recommendation</button><button type="button" className="btn btn-secondary" onClick={() => void fetchSummary(false)} disabled={aiLoading || summaryLoading} title={aiStatus?.configured ? 'Ask the configured AI model for a comparison summary' : 'AI is not configured, so this returns the rule-based summary'}>{aiLoading ? <span className="spinner spinner-sm" /> : <Sparkles size={15} />}{aiStatus?.configured ? 'AI comparison summary' : 'Refresh summary'}</button></div>
              {summaryStale && <p className="small text-amber" style={{ marginTop: 10 }}>Priorities changed. Press “Recalculate recommendation” to update the ranking.</p>}
            </section>
            <section className="card summary-card">
              <div className="card-head"><div><h3>Comparison summary</h3><p className="muted small">{summary?.source === 'ai' ? 'AI-generated from the stored metrics and your priorities. Estimates only.' : 'Rule-based summary from stored metrics and your priority weights.'}</p></div>{summary && <Badge tone={summary.source === 'ai' ? 'blue' : 'neutral'}>{summary.source === 'ai' ? 'AI summary' : 'Rule-based'}</Badge>}</div>
              {summaryError && <ErrorBanner message={summaryError} onRetry={() => void fetchSummary(false)} />}
              {summaryLoading ? <LoadingBlock label="Calculating weighted ranking…" /> : summary ? <><Markdown content={summary.note} /><div className="weighted-ranking">{summary.weightedRanking.map((r: any, idx: number) => <button type="button" key={r.ideaId} className="mini-idea-row" onClick={() => navigate(`/idea/${r.ideaId}`)}><span className="rank-num">{idx + 1}</span><span className="mini-idea-main"><strong>{r.name}</strong><span className="small muted">Weighted priority match</span></span><span className="mini-score">{r.score}</span></button>)}</div></> : <p className="muted small">Add at least two businesses to generate a summary.</p>}
              {!aiStatus?.configured && <InfoNote tone="info">AI is not configured, so the summary is rule-based and labeled as such. Add a server API key to use the AI comparison summary.</InfoNote>}
            </section>
          </div>

          {summary && <div className="section-head"><div><h2>Best pick for each goal</h2><p className="muted">Picks use {summary.source === 'ai' ? 'the AI summary over the stored data' : 'deterministic rules over stored data'}.</p></div></div>}
          {summary && <div className="pick-grid">{PICK_LABELS.map((p) => { const pick = summary.picks[p.key]; if (!pick) return null; return <button type="button" key={p.key} className={`pick-card ${p.key === 'bestOverall' ? 'pick-featured' : ''}`} onClick={() => navigate(`/idea/${pick.ideaId}`)}><div className="row-gap wrap"><Badge tone={p.key === 'bestOverall' ? 'emerald' : 'blue'}>{p.label}</Badge>{p.key === 'bestOverall' && <Badge tone="emerald">Recommended</Badge>}</div><strong>{pick.name}</strong><p className="small muted">{pick.reason}</p><span className="link-btn">Open profile <ArrowUpRight size={13} /></span></button>; })}</div>}
          <section className="card combined-summary"><h3>Top recommendation for your priorities</h3>{summary?.picks?.bestOverall ? <p><strong>{summary.picks.bestOverall.name}</strong> ranks first with a weighted match of {summary.weightedRanking[0]?.score}/100 based on your current priorities. {summary.picks.bestOverall.reason}</p> : <p className="muted">No summary yet.</p>}</section>
        </>}
      </>}
      <InfoNote tone="info">Scores, demand and profit ranges are estimates. Break-even and recovery use each business's default finance assumptions and are shown before tax. Open a business profile or Financial Projections to change assumptions.</InfoNote>
    </div>
  );
}
