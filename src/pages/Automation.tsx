import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bot, BrainCircuit, CheckCircle2, ChevronDown, Clock, Download, RefreshCw, ShieldCheck, Workflow } from 'lucide-react';
import { useApp } from '../state';
import type { AutomationRecord } from '../types';
import { api, errorMessage } from '../lib/api';
import { Badge, EmptyState, ErrorBanner, InfoNote, LoadingBlock, PageHeader } from '../components/ui';
import { downloadMarkdown, downloadPdf, type ExportDoc } from '../lib/export';

const STATUSES: AutomationRecord['status'][] = ['Planned', 'In Progress', 'Implemented', 'Testing', 'Active', 'Needs Improvement'];
const STATUS_TONE: Record<string, 'neutral' | 'blue' | 'violet' | 'amber' | 'emerald' | 'red'> = { Planned: 'neutral', 'In Progress': 'blue', Implemented: 'violet', Testing: 'amber', Active: 'emerald', 'Needs Improvement': 'red' };

export function Automation() {
  const { ideas, savedIds, route, toast } = useApp();
  const queryIdea = route.query.get('idea');
  const projectId = route.query.get('project');
  const initial = ideas.find((i) => i.id === queryIdea) || ideas.find((i) => savedIds.includes(i.id)) || ideas[0];
  const [ideaId, setIdeaId] = useState(initial?.id ?? '');
  const [records, setRecords] = useState<AutomationRecord[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState<string | null>(null);
  const idea = ideas.find((i) => i.id === ideaId);

  async function load(id: string) {
    if (!id) return; setLoading(true); setError('');
    try { const res = await api.get(`/api/ideas/${id}/automations${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`); setRecords(res.records); if (res.records[0]) setOpenId((prev) => prev ?? res.records[0].id); }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }
  useEffect(() => { if (ideaId) void load(ideaId); }, [ideaId]);
  useEffect(() => { if (queryIdea && ideas.some((i) => i.id === queryIdea)) setIdeaId(queryIdea); }, [queryIdea, ideas]);

  const stats = useMemo(() => ({ active: records.filter((r) => r.status === 'Active').length, testing: records.filter((r) => r.status === 'Testing').length, planned: records.filter((r) => r.status === 'Planned' || r.status === 'In Progress').length, hours: records.reduce((s, r) => s + Number(r.hoursSaved || 0), 0), monthly: records.reduce((s, r) => s + Number(r.monthlyCost || 0), 0), setup: records.reduce((s, r) => s + Number(r.setupCost || 0), 0) }), [records]);

  async function setStatus(rec: AutomationRecord, status: AutomationRecord['status']) {
    setUpdating(rec.id);
    try {
      const res = await api.patch(`/api/automations/${rec.id}`, { status });
      setRecords((prev) => prev.map((r) => (r.id === rec.id ? res.record : r)));
      toast(status === 'Active' ? 'Status saved as Active. Only keep this status if the workflow is really connected and tested.' : `Automation marked “${status}”.`, status === 'Active' ? 'info' : 'success');
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setUpdating(null); }
  }

  function exportDoc(): ExportDoc {
    return {
      title: `${idea?.name ?? 'Business'} — AI Automation Plan`, subtitle: `${records.length} workflows · statuses are user-set and only “Active” should be used for verified, connected workflows`,
      meta: [{ label: 'Business', value: idea?.name ?? '' }, { label: 'Workflows', value: String(records.length) }, { label: 'Active (verified by user)', value: `${stats.active}` }, { label: 'Estimated hours saved per week', value: `${stats.hours}` }, { label: 'Estimated monthly tool cost', value: `$${stats.monthly.toLocaleString()}` }],
      sections: records.map((r, i) => ({ heading: `${i + 1}. ${r.task}`, content: `- **Status:** ${r.status}\n- **Category:** ${r.category}\n- **Trigger event:** ${r.trigger}\n- **Current manual workflow:** ${r.manualWorkflow}\n- **Recommended automated workflow:** ${r.automatedWorkflow}\n- **Required tools:** ${r.tools.join(', ')}\n- **Required integrations:** ${r.integrations.join(', ')}\n- **Estimated setup cost:** $${r.setupCost.toLocaleString()}\n- **Estimated monthly cost:** $${r.monthlyCost.toLocaleString()}\n- **Estimated hours saved per week:** ${r.hoursSaved}\n- **Estimated financial benefit:** ${r.financialBenefit}\n- **Human approval requirements:** ${r.humanApproval}\n- **Failure handling:** ${r.failureHandling}\n- **Maintenance:** ${r.maintenance}\n\n**Setup steps**\n${r.setupSteps.map((s, j) => `${j + 1}. ${s}`).join('\n')}\n\n**Workflow diagram**\n${r.steps.join(' → ')}` })),
      limitations: ['Cost, time savings and benefit figures are estimates, not measured results.', 'An automation is not active just because it appears here. Connect and test each workflow, keep failure handling in place and use human approval where required.', 'AI output can be wrong. Never auto-send billing, legal, medical or complaint replies.'],
    };
  }

  return (
    <div className="page">
      <PageHeader eyebrow="AI Automation Strategist" title="Remove repeated work without losing control" subtitle="Plan every workflow with triggers, tools, costs, human approval and failure handling. Mark status honestly: Planned → Testing → Active only after a real connected test." actions={<><label className="compact-field"><span>Business</span><select value={ideaId} onChange={(e) => { setIdeaId(e.target.value); setOpenId(null); }}>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label><button type="button" className="btn btn-secondary" onClick={() => void downloadPdf(exportDoc()).catch((err) => toast(errorMessage(err), 'error'))}><Download size={15} />Export PDF</button><button type="button" className="btn btn-secondary" onClick={() => downloadMarkdown(exportDoc())}>Markdown</button></>} />

      <div className="output-grid automation-stats">
        <div className="output-card tone-blue"><span>Workflows planned</span><strong>{records.length}</strong><small>{stats.planned} planned or in progress · {stats.testing} testing</small></div>
        <div className="output-card tone-emerald"><span>Active workflows</span><strong>{stats.active}</strong><small>Marked Active by you after a connected test</small></div>
        <div className="output-card tone-amber"><span>Estimated hours saved</span><strong>{stats.hours} hrs</strong><small>Per week across all planned workflows</small></div>
        <div className="output-card tone-blue"><span>Estimated tool cost</span><strong>${stats.monthly.toLocaleString()}/mo</strong><small>${stats.setup.toLocaleString()} one-time setup estimate</small></div>
      </div>
      <InfoNote tone="warn"><strong>Truth rule:</strong> New workflows start as “Planned”. A workflow is not active just because it is in this plan. Set “Active” only after you connect the tools, test a real record and confirm the fallback works. This app does not connect to your workflow tools, so it cannot verify them for you.</InfoNote>
      {error && <ErrorBanner message={error} onRetry={() => void load(ideaId)} />}
      {loading ? <LoadingBlock label="Building your automation plan…" /> : records.length === 0 ? <EmptyState icon={<Workflow size={24} />} title="No workflows for this business" text="Choose another business or refresh." /> : (
        <div className="automation-list">
          {records.map((r) => {
            const open = openId === r.id;
            return (
              <article key={r.id} className={`card automation-card ${open ? 'open' : ''}`}>
                <div className="automation-head">
                  <button type="button" className="automation-main" onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open}>
                    <span className="automation-icon"><Bot size={18} /></span>
                    <span><span className="row-gap wrap"><Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge><Badge tone="neutral">{r.category}</Badge></span><strong>{r.task}</strong><small className="muted">Trigger: {r.trigger} · saves about {r.hoursSaved} hrs/week · ${r.monthlyCost}/mo</small></span>
                  </button>
                  <div className="automation-status"><select value={r.status} onChange={(e) => void setStatus(r, e.target.value as AutomationRecord['status'])} disabled={updating === r.id} aria-label={`Status for ${r.task}`}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select><ChevronDown size={18} className="accordion-chevron" /></div>
                </div>
                {open && <div className="automation-body">
                  <div className="workflow-diagram" aria-label="Workflow diagram">{r.steps.map((s, idx) => <div key={idx} className="workflow-step-wrap"><div className={`workflow-node ${idx === 0 ? 'start' : idx === r.steps.length - 1 ? 'end' : ''}`}>{idx === 0 ? <span className="workflow-step-num">Trigger</span> : idx === r.steps.length - 1 ? <span className="workflow-step-num">Result</span> : null}<span>{s}</span></div>{idx < r.steps.length - 1 && <ArrowRight size={17} className="workflow-arrow" />}</div>)}</div>
                  <div className="automation-detail-grid">
                    <div className="detail-block"><h4><span>1</span> Task being automated</h4><p><strong>{r.task}</strong> in the {r.category.toLowerCase()} workflow.</p></div>
                    <div className="detail-block"><h4><span>2</span> Current manual workflow</h4><p>{r.manualWorkflow}</p></div>
                    <div className="detail-block"><h4><span>3</span> Recommended automated workflow</h4><p>{r.automatedWorkflow}</p></div>
                    <div className="detail-block"><h4><span>4</span> Trigger event</h4><p>{r.trigger}</p></div>
                    <div className="detail-block"><h4><span>5</span> Required software</h4><div className="chip-row">{r.tools.map((t) => <Badge key={t} tone="blue">{t}</Badge>)}</div></div>
                    <div className="detail-block"><h4><span>6</span> Required integrations</h4><div className="chip-row">{r.integrations.map((t) => <Badge key={t} tone="neutral">{t}</Badge>)}</div></div>
                    <div className="detail-block detail-block-wide"><h4><span>7</span> Step-by-step setup instructions</h4><ol className="step-list">{r.setupSteps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>
                    <div className="detail-block detail-stat"><h4><span>8</span> Setup cost</h4><strong>${r.setupCost.toLocaleString()}</strong><small>Estimated one-time</small></div>
                    <div className="detail-block detail-stat"><h4><span>9</span> Monthly cost</h4><strong>${r.monthlyCost.toLocaleString()}/mo</strong><small>Estimated tool and usage cost</small></div>
                    <div className="detail-block detail-stat"><h4><span>10</span> Hours saved</h4><strong className="text-blue">{r.hoursSaved} hrs/week</strong><small>Estimated, not measured</small></div>
                    <div className="detail-block"><h4><span>11</span> Estimated financial benefit</h4><p>{r.financialBenefit}</p></div>
                    <div className="detail-block"><h4><span>12</span> Human approval requirements</h4><p><ShieldCheck size={14} className="inline-icon" />{r.humanApproval}</p></div>
                    <div className="detail-block"><h4><span>13</span> Failure handling</h4><p>{r.failureHandling}</p></div>
                    <div className="detail-block"><h4><span>14</span> Maintenance requirements</h4><p><RefreshCw size={14} className="inline-icon" />{r.maintenance}</p></div>
                  </div>
                  <div className="automation-foot"><span className="small muted"><Clock size={13} /> Steps are numbered to match the required automation plan. Status is saved to your account.</span>{r.status === 'Active' && <Badge tone="emerald"><CheckCircle2 size={13} />User-verified status</Badge>}</div>
                </div>}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
