import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BrainCircuit, CheckCircle2, ChevronDown, Download, Save, Sparkles, Square, Wand2 } from 'lucide-react';
import { useApp } from '../state';
import type { Idea } from '../types';
import { api, errorMessage, ApiError } from '../lib/api';
import { AiSetupNotice, Badge, EmptyState, ErrorBanner, InfoNote, LoadingBlock, PageHeader } from '../components/ui';
import { formatMoney } from '../lib/finance';
import { scoreIdea } from '../lib/scoring';
import { downloadMarkdown, downloadPdf, type ExportDoc } from '../lib/export';

interface Change { id: string; area: string; title: string; before: string; after: string; costSavings: string; revenueImpact: string; profitImpact: string; timeSavings: string; requirements: string[]; tradeoffs: string[]; risks: string[]; apply: Record<string, number> }
interface Result { source: 'ai' | 'rule-based'; summary: string; changes: Change[]; caveats: string[] }

export function Optimize() {
  const { route, ideas, preferences, navigate, toast, aiStatus, refreshAiStatus, updateIdea } = useApp();
  const id = route.parts[1] ?? '';
  const idea = ideas.find((i) => i.id === id);
  const [result, setResult] = useState<Result | null>(null);
  const [ruleResult, setRuleResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const configured = Boolean(aiStatus?.configured);

  useEffect(() => {
    if (!id) return; setLoading(true); setError('');
    api.get(`/api/ideas/${id}/optimize`).then((res) => { setRuleResult(res.result); setResult(res.result); setSelected(Object.fromEntries(res.result.changes.map((c: Change, i: number) => [c.id, i < 2]))); setOpenId(res.result.changes[0]?.id ?? null); }).catch((err) => setError(errorMessage(err))).finally(() => setLoading(false));
  }, [id]);

  async function runAi() {
    if (!configured) { setError('AI is not configured. Add GEMINI_API_KEY on the server to use AI optimization. The rule-based review is ready.'); return; }
    setAiLoading(true); setError(''); const controller = new AbortController(); abortRef.current = controller;
    try {
      const res = await api.post('/api/ai/optimize', { ideaId: id }, { signal: controller.signal });
      setResult(res.result); setSelected(Object.fromEntries(res.result.changes.map((c: Change, _i: number) => [c.id, false]))); setOpenId(res.result.changes[0]?.id ?? null); toast('AI optimization suggestions ready. Review trade-offs before applying.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AI_CANCELLED') toast('AI optimization cancelled.', 'info'); else setError(errorMessage(err));
    } finally { setAiLoading(false); abortRef.current = null; await refreshAiStatus(); }
  }
  function useRuleResult() { if (ruleResult) { setResult(ruleResult); setSelected(Object.fromEntries(ruleResult.changes.map((c, i) => [c.id, i < 2]))); setOpenId(ruleResult.changes[0]?.id ?? null); setError(''); } }

  const chosen = useMemo(() => (result?.changes ?? []).filter((c) => selected[c.id]), [result, selected]);
  async function apply() {
    if (chosen.length === 0) return; setApplying(true); setError('');
    try {
      const res = await api.post(`/api/ideas/${id}/optimize/apply`, { changes: chosen });
      updateIdea(res.idea); toast(`Created optimized copy: “${res.idea.name}”. Your original idea is unchanged.`); navigate(`/idea/${res.idea.id}`);
    } catch (err) { setError(errorMessage(err)); } finally { setApplying(false); }
  }
  function exportDoc(): ExportDoc {
    if (!idea || !result) throw new Error('No optimization result');
    return {
      title: `${idea.name} — Optimization Review`, subtitle: `${result.source === 'ai' ? 'AI-generated suggestions (estimates)' : 'Rule-based suggestions'} · review before applying`,
      meta: [{ label: 'Business', value: idea.name }, { label: 'Current score', value: `${scoreIdea(idea, preferences.weights)}/100` }, { label: 'Changes proposed', value: String(result.changes.length) }, { label: 'Source', value: result.source }],
      sections: [{ heading: 'Summary', content: result.summary }, ...result.changes.map((c, i) => ({ heading: `${i + 1}. ${c.title} (${c.area})`, content: `**Before:** ${c.before}\n\n**After:** ${c.after}\n\n- **Cost savings:** ${c.costSavings}\n- **Revenue impact:** ${c.revenueImpact}\n- **Profit impact:** ${c.profitImpact}\n- **Time savings:** ${c.timeSavings}\n\n**Requirements**\n${c.requirements.map((x) => `- ${x}`).join('\n')}\n\n**Trade-offs**\n${c.tradeoffs.map((x) => `- ${x}`).join('\n')}\n\n**Risks**\n${c.risks.map((x) => `- ${x}`).join('\n')}` }))],
      limitations: [...result.caveats, 'Applying changes creates a new optimized copy. Figures are model estimates, not measured results or promises.'],
    };
  }

  if (!idea) return <div className="page"><EmptyState icon={<Wand2 size={24} />} title="Business not found" text="This opportunity may have been deleted." action={<button type="button" className="btn btn-primary" onClick={() => navigate('/finder')}>Open Finder</button>} /></div>;

  return (
    <div className="page">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`/idea/${id}`)}><ArrowLeft size={14} />Back to {idea.name}</button>
      <PageHeader eyebrow="Business Model Optimizer" title="Improve the economics before you spend" subtitle="See the current model, compare concrete changes, and apply only the ones you accept. Applying creates a new optimized copy; your original idea is never overwritten." actions={result ? <><button type="button" className="btn btn-secondary" onClick={() => void downloadPdf(exportDoc()).catch((err) => toast(errorMessage(err), 'error'))}><Download size={15} />Export PDF</button><button type="button" className="btn btn-secondary" onClick={() => downloadMarkdown(exportDoc())}>Markdown</button></> : undefined} />

      <section className="card optimize-current"><div><span className="eyebrow">Current model</span><h2>{idea.name}</h2><div className="row-gap wrap"><Badge tone="violet">{idea.category}</Badge>{idea.parentId && <Badge tone="amber">Optimized copy</Badge>}</div></div><div className="optimize-stats"><div><span>Score</span><strong>{scoreIdea(idea, preferences.weights)}/100</strong></div><div><span>Startup cost</span><strong>{formatMoney(idea.startupCost)}</strong></div><div><span>Monthly overhead</span><strong>{formatMoney(idea.monthlyOverhead)}</strong></div><div><span>Profit range</span><strong>{formatMoney(idea.profitLow)}–{formatMoney(idea.profitHigh)}</strong></div><div><span>Automation</span><strong>{idea.automation}/100</strong></div><div><span>Owner hours</span><strong>{idea.ownerHours}/wk</strong></div></div></section>

      <div className="optimize-source-row">
        <button type="button" className={`optimize-source ${result?.source === 'rule-based' ? 'active' : ''}`} onClick={useRuleResult} disabled={!ruleResult || aiLoading}><span><Sparkles size={17} />Rule-based review</span><small>Instant. Uses the model's numbers only. No AI needed.</small></button>
        <button type="button" className={`optimize-source ${result?.source === 'ai' ? 'active' : ''}`} onClick={() => void runAi()} disabled={!configured || aiLoading}><span><BrainCircuit size={17} />AI optimization {aiLoading && <span className="spinner spinner-sm" />}</span><small>{configured ? 'AI proposes 4–6 changes with trade-offs and risks. Estimates only.' : 'Requires an AI key on the server.'}</small></button>
        {aiLoading && <button type="button" className="btn btn-danger" onClick={() => abortRef.current?.abort()}><Square size={15} />Stop AI review</button>}
      </div>
      {!configured && <AiSetupNotice compact />}
      {error && <ErrorBanner message={error} onRetry={configured && !result ? () => void runAi() : undefined} />}

      {loading ? <LoadingBlock label="Reviewing the business model…" /> : result && <>
        <section className="card optimize-summary"><div className="card-head"><div><h3>{result.source === 'ai' ? 'AI optimization review' : 'Rule-based optimization review'}</h3><p className="muted small">Results are model estimates and suggestions, not measured outcomes.</p></div><Badge tone={result.source === 'ai' ? 'blue' : 'neutral'}>{result.source === 'ai' ? 'AI-generated estimates' : 'Rule-based · non-AI'}</Badge></div><p>{result.summary}</p><InfoNote tone="warn">{result.caveats.join(' ')}</InfoNote></section>

        <div className="section-head"><div><h2>Proposed changes</h2><p className="muted">Select the changes you want. Open each card to inspect requirements, trade-offs and risks.</p></div><span className="small muted">{chosen.length} of {result.changes.length} selected</span></div>
        <div className="optimize-list">{result.changes.map((c, idx) => { const open = openId === c.id; const checked = Boolean(selected[c.id]); return <article key={c.id} className={`card optimize-card ${open ? 'open' : ''} ${checked ? 'selected' : ''}`}><div className="optimize-card-head"><label className="optimize-check" title="Select this change"><input type="checkbox" checked={checked} onChange={(e) => setSelected((prev) => ({ ...prev, [c.id]: e.target.checked }))} /></label><button type="button" className="optimize-card-main" onClick={() => setOpenId(open ? null : c.id)} aria-expanded={open}><span className="optimize-num">{idx + 1}</span><span><span className="row-gap wrap"><Badge tone="blue">{c.area}</Badge></span><strong>{c.title}</strong><small className="muted">Profit impact: {c.profitImpact} · Cost: {c.costSavings}</small></span></button><ChevronDown size={18} className="accordion-chevron" /></div>{open && <div className="optimize-card-body"><div className="before-after"><div className="before"><span>Before</span><p>{c.before}</p></div><div className="after"><span>After</span><p>{c.after}</p></div></div><div className="impact-grid"><div><span>Cost savings</span><strong>{c.costSavings}</strong></div><div><span>Revenue impact</span><strong>{c.revenueImpact}</strong></div><div><span>Profit impact</span><strong>{c.profitImpact}</strong></div><div><span>Time savings</span><strong>{c.timeSavings}</strong></div></div><div className="optimize-detail-grid"><div><h4>Requirements</h4><ul className="bullet-list">{c.requirements.map((x, i) => <li key={i}>{x}</li>)}</ul></div><div><h4>Trade-offs</h4><ul className="bullet-list">{c.tradeoffs.map((x, i) => <li key={i}>{x}</li>)}</ul></div><div><h4>Risks</h4><ul className="bullet-list">{c.risks.map((x, i) => <li key={i}>{x}</li>)}</ul></div></div></div>}</article>; })}</div>

        <div className="optimize-apply card"><div><h3><CheckCircle2 size={18} />Apply selected changes</h3><p className="muted small">Creates a new optimized copy of this idea with {chosen.length} change{chosen.length === 1 ? '' : 's'} applied to the model numbers: startup cost, overhead, price, automation, owner hours, recurring score and churn. The original idea stays unchanged. Plans and projects are not moved.</p></div><button type="button" className="btn btn-primary" onClick={() => void apply()} disabled={applying || chosen.length === 0}><Save size={16} />{applying ? 'Creating optimized copy…' : `Create optimized copy (${chosen.length})`}</button></div>
      </>}
    </div>
  );
}
