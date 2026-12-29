import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Circle, Clock, DollarSign, ListChecks, Plus, Rocket, Wrench } from 'lucide-react';
import { useApp } from '../state';
import type { ChecklistPhase } from '../types';
import { api, errorMessage } from '../lib/api';
import { Badge, EmptyState, ErrorBanner, InfoNote, LoadingBlock, PageHeader } from '../components/ui';
import { downloadMarkdown, downloadPdf, type ExportDoc } from '../lib/export';

export function Checklist() {
  const { ideas, savedIds, route, toast, navigate } = useApp();
  const queryProject = route.query.get('project'); const queryIdea = route.query.get('idea');
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState(queryProject || '');
  const [ideaId, setIdeaId] = useState(queryIdea || '');
  const [phases, setPhases] = useState<ChecklistPhase[]>([]);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({});
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const loadedIdea = useRef('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await api.get('/api/projects'); setProjects(res.projects);
        let nextProjectId = '';
        let nextIdeaId = '';
        if (queryProject) { const p = res.projects.find((x: any) => x.id === queryProject); if (p) { nextProjectId = p.id; nextIdeaId = p.ideaId; } }
        if (!nextIdeaId) {
          nextIdeaId = queryIdea || ideaId || res.projects[0]?.ideaId || ideas.find((i) => savedIds.includes(i.id))?.id || ideas[0]?.id || '';
          const existing = res.projects.find((x: any) => x.ideaId === nextIdeaId);
          if (existing) nextProjectId = existing.id;
        }
        setIdeaId(nextIdeaId); setProjectId(nextProjectId);
      } catch (err) { setError(errorMessage(err)); }
    })();
  }, [queryProject, queryIdea, reloadToken]);

  const project = projects.find((p) => p.id === projectId);
  const effectiveIdea = ideaId || project?.ideaId || '';

  useEffect(() => {
    if (projectId && project && project.ideaId !== ideaId) setIdeaId(project.ideaId);
  }, [projectId, project]);

  useEffect(() => {
    if (!effectiveIdea || loadedIdea.current === effectiveIdea) return;
    loadedIdea.current = effectiveIdea; setLoading(true); setError('');
    api.get(`/api/ideas/${effectiveIdea}/checklist`).then((res) => { setPhases(res.phases); setChecks(project && project.ideaId === effectiveIdea ? project.checklist : {}); }).catch((err) => setError(errorMessage(err))).finally(() => setLoading(false));
  }, [effectiveIdea, reloadToken]);

  useEffect(() => { if (project && project.ideaId === effectiveIdea) setChecks(project.checklist ?? {}); }, [projectId]);

  function chooseIdea(id: string) {
    setIdeaId(id); loadedIdea.current = ''; setChecks({});
    const existing = projects.find((p) => p.ideaId === id);
    setProjectId(existing?.id ?? ''); setOpenItems({});
  }
  function chooseProject(id: string) {
    if (!id) { setProjectId(''); setChecks({}); return; }
    const p = projects.find((x) => x.id === id); if (!p) return;
    loadedIdea.current = ''; setProjectId(id); setIdeaId(p.ideaId); setChecks(p.checklist ?? {}); setOpenItems({});
  }
  async function startProject() {
    if (!effectiveIdea) return; setCreating(true);
    try { const res = await api.post('/api/projects', { ideaId: effectiveIdea }); const p = res.project; setProjects((prev) => [p, ...prev]); setProjectId(p.id); setChecks(p.checklist ?? {}); navigate(`/checklist?project=${p.id}`); toast('Project created. Checklist progress and the first seven tasks are now tracked in your workspace.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setCreating(false); }
  }
  async function toggle(itemId: string, value: boolean) {
    if (!projectId || !project) { toast('Start a project to save checklist progress.', 'info'); return; }
    setBusyItem(itemId); setChecks((prev) => ({ ...prev, [itemId]: value }));
    try { const res = await api.patch(`/api/projects/${projectId}`, { checklist: { [itemId]: value } }); const p = res.project; setProjects((prev) => prev.map((x) => (x.id === p.id ? p : x))); setChecks(p.checklist ?? {}); if (value) toast('Checklist item completed.'); }
    catch (err) { setChecks((prev) => ({ ...prev, [itemId]: !value })); toast(errorMessage(err), 'error'); } finally { setBusyItem(null); }
  }

  const stats = useMemo(() => { let total = 0, done = 0; const byPhase: Record<number, { total: number; done: number }> = {}; for (const p of phases) { byPhase[p.phase] = { total: p.items.length, done: 0 }; p.items.forEach((it) => { total++; if (checks[it.id]) { done++; byPhase[p.phase].done++; } }); } return { total, done, pct: total ? Math.round((done / total) * 100) : 0, byPhase }; }, [phases, checks]);

  function exportDoc(): ExportDoc {
    const idea = ideas.find((i) => i.id === effectiveIdea);
    return {
      title: `${idea?.name ?? 'Business'} — Launch Checklist`, subtitle: `${stats.done} of ${stats.total} tasks complete (${stats.pct}%) · 14 phases`,
      meta: [{ label: 'Business', value: idea?.name ?? '' }, { label: 'Progress', value: `${stats.done}/${stats.total} (${stats.pct}%)` }, { label: 'Project', value: project?.name ?? 'No project linked' }, { label: 'Exported', value: new Date().toLocaleString() }],
      sections: phases.map((p) => ({ heading: `Phase ${p.phase}: ${p.name}`, content: p.items.map((it: any) => `- [${checks[it.id] ? 'x' : ' '}] **${it.title}**\n  - Cost: ${it.cost} · Time: ${it.time} · Tools: ${it.tools.join(', ')}\n  - Dependencies: ${it.dependencies.length ? it.dependencies.join('; ') : 'None'}\n  - Steps: ${it.instructions.join(' ')}`).join('\n') })),
      limitations: ['Cost and time ranges are planning estimates for this business model. Confirm local prices, permits, taxes and rules before spending.', 'This checklist is general business information, not legal, tax or financial advice.'],
    };
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Launch Checklist" title="A 14-phase launch map, one task at a time" subtitle="Every item includes exact instructions, estimated cost, time, tools and dependencies. Progress is saved to the linked project." actions={<><label className="compact-field"><span>Business</span><select value={effectiveIdea} onChange={(e) => chooseIdea(e.target.value)}>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label><button type="button" className="btn btn-secondary" onClick={() => void downloadPdf(exportDoc()).catch((err) => toast(errorMessage(err), 'error'))} disabled={!phases.length}>Export PDF</button><button type="button" className="btn btn-secondary" onClick={() => downloadMarkdown(exportDoc())} disabled={!phases.length}>Markdown</button></>} />

      {error && <ErrorBanner message={error} onRetry={() => { loadedIdea.current = ''; setReloadToken((t) => t + 1); }} />}
      {!projectId ? <div className="card setup-card"><div className="setup-icon"><Rocket size={22} /></div><div><h3>Start this business project to save progress</h3><p className="muted">Checklist ticks, the first seven launch tasks and your notes are saved inside a project workspace. A project also lets you track real expenses, revenue and milestones.</p><button type="button" className="btn btn-primary" onClick={() => void startProject()} disabled={creating || !effectiveIdea}>{creating ? <span className="spinner spinner-sm" /> : <Plus size={15} />}Start Business Project</button></div></div> : <div className="checklist-project-bar card"><div><strong>Linked project: {project?.name ?? '…'}</strong><span className="small muted">Progress saved automatically to this project.</span></div><div className="row-gap"><label className="compact-field"><span>Switch saved project</span><select value={projectId} onChange={(e) => chooseProject(e.target.value)}><option value="">No project (choose)</option>{projects.filter((p) => p.ideaId === effectiveIdea).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/projects/${projectId}`)}>Open workspace</button></div></div>}

      {loading ? <LoadingBlock label="Loading your 14-phase checklist…" /> : phases.length === 0 ? (!error && <EmptyState icon={<ListChecks size={24} />} title="Choose a business" text="Select a business opportunity to load its launch checklist." />) : <>
        <section className="card checklist-overview"><div className="checklist-progress-top"><div><span className="eyebrow">Overall launch progress</span><h2>{stats.done} of {stats.total} tasks complete</h2></div><div className="checklist-pct">{stats.pct}%</div></div><div className="progress"><div className="progress-fill" style={{ width: `${stats.pct}%` }} /></div><div className="phase-pills">{phases.map((p) => { const s = stats.byPhase[p.phase]; const pct = s.total ? Math.round((s.done / s.total) * 100) : 0; return <a key={p.id} href={`#phase-${p.phase}`} className={`phase-pill ${pct === 100 ? 'done' : pct > 0 ? 'active' : ''}`}><span>{p.phase}</span>{p.name}<strong>{s.done}/{s.total}</strong></a>; })}</div></section>
        <div className="checklist-phases">{phases.map((p) => { const s = stats.byPhase[p.phase]; const pct = s.total ? Math.round((s.done / s.total) * 100) : 0; return <section key={p.id} id={`phase-${p.phase}`} className="card checklist-phase"><div className="card-head"><div><div className="row-gap"><span className="phase-number">{p.phase}</span><h3>Phase {p.phase}: {p.name}</h3></div><p className="muted small">{s.done} of {s.total} tasks complete</p></div><Badge tone={pct === 100 ? 'emerald' : pct > 0 ? 'blue' : 'neutral'}>{pct}%</Badge></div><div className="progress"><div className="progress-fill" style={{ width: `${pct}%` }} /></div><div className="checklist-items">{p.items.map((it: any) => { const done = Boolean(checks[it.id]); const open = Boolean(openItems[it.id]); return <div key={it.id} className={`checklist-item ${done ? 'done' : ''} ${open ? 'open' : ''}`}><div className="checklist-item-row"><button type="button" className="task-check" onClick={() => void toggle(it.id, !done)} disabled={busyItem === it.id} title={done ? 'Mark as not done' : 'Mark complete'}>{done ? <CheckCircle2 size={21} className="text-emerald" /> : <Circle size={21} />}</button><button type="button" className="checklist-item-main" onClick={() => setOpenItems((prev) => ({ ...prev, [it.id]: !open }))} aria-expanded={open}><strong>{it.title}</strong><span className="checklist-meta small muted"><span><DollarSign size={12} />{it.cost}</span><span><Clock size={12} />{it.time}</span><span><Wrench size={12} />{it.tools.slice(0, 3).join(', ')}{it.tools.length > 3 ? ` +${it.tools.length - 3}` : ''}</span></span></button><ChevronDown size={17} className="accordion-chevron" /></div>{open && <div className="checklist-item-body"><h5>Exact steps</h5><ol className="step-list">{it.instructions.map((x: string, i: number) => <li key={i}>{x}</li>)}</ol><div className="checklist-detail-grid"><div><h5>Tools needed</h5><div className="chip-row">{it.tools.map((t: string) => <Badge key={t} tone="neutral">{t}</Badge>)}</div></div><div><h5>Dependencies</h5><p className="small">{it.dependencies.length ? it.dependencies.join('; ') : 'None. You can do this now.'}</p></div><div><h5>Estimated cost & time</h5><p className="small">{it.cost} · {it.time}</p></div></div></div>}</div>; })}</div></section>; })}</div>
        <InfoNote tone="warn">Cost and time ranges are planning estimates. Confirm local registration, licensing, insurance and tax rules with the proper authority or a qualified professional. This checklist is general information, not legal or tax advice.</InfoNote>
      </>}
    </div>
  );
}
