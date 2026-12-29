import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronLeft, Circle, Copy, Download, Edit3, FileText, Loader2, Play, RefreshCw, Save, Square, Trash2, Wand2, X } from 'lucide-react';
import { useApp } from '../state';
import type { BusinessPlan, PlanSection } from '../types';
import { api, errorMessage, ApiError } from '../lib/api';
import { AiSetupNotice, Badge, ConfirmDialog, CopyButton, EmptyState, ErrorBanner, InfoNote, LoadingBlock, Markdown, PageHeader } from '../components/ui';
import { downloadCsv, downloadDocx, downloadMarkdown, downloadPdf, downloadText, downloadXlsx, type ExportDoc } from '../lib/export';

const TOTAL = 35;
const CHAPTER_TITLES = ['Executive Summary', 'Business Description', 'Business Mission and Objectives', 'Market Research', 'Competitive Analysis', 'Target Customer', 'Products and Services', 'Pricing Strategy', 'Revenue Model', 'Startup Budget', 'Monthly Operating Budget', 'Financial Projections', 'Business Registration and Compliance', 'Branding and Business Identity', 'Website Development', 'Software and Technology Stack', 'AI Automation Strategy', 'Human Leverage Strategy', 'Marketing Strategy', 'Sales Strategy', 'Customer Acquisition', 'Customer Retention', 'Business Operations', 'Standard Operating Procedures', 'Hiring and Delegation', 'Risk Management', 'Scaling Strategy', 'First 7-Day Launch Plan', 'First 30-Day Launch Plan', 'First 60-Day Growth Plan', 'First 90-Day Growth Plan', '12-Month Business Growth Roadmap', 'Key Performance Indicators', 'Business Launch Checklist', 'Final Recommendations'];

interface Progress { running: boolean; current: number; total: number; chapter: number; label: string; }

export function Plans() {
  const { ideas, aiStatus, refreshAiStatus, toast, navigate, route } = useApp();
  const [planList, setPlanList] = useState<any[]>([]);
  const [plan, setPlan] = useState<BusinessPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [activeChapter, setActiveChapter] = useState(1);
  const [progress, setProgress] = useState<Progress>({ running: false, current: 0, total: TOTAL, chapter: 0, label: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [starterBusy, setStarterBusy] = useState(false);
  const [confirmStarter, setConfirmStarter] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickIdea, setPickIdea] = useState(ideas[0]?.id ?? '');
  const [creating, setCreating] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const autoRef = useRef('');
  const aiReady = Boolean(aiStatus?.configured);
  const editedSections = useRef<Set<number>>(new Set());

  const loadList = useCallback(async () => { try { const res = await api.get('/api/plans'); setPlanList(res.plans); } catch (err) { toast(errorMessage(err), 'error'); } finally { setLoading(false); } }, [toast]);
  const openPlan = useCallback(async (id: string) => {
    setLoadingPlan(true); setError(''); setNotice(''); setEditMode(false);
    try {
      const res = await api.get<{ plan: BusinessPlan }>(`/api/plans/${id}`);
      editedSections.current = new Set(res.plan.sections.filter((s) => s.source === 'edited').map((s) => s.chapterNumber));
      setPlan(res.plan);
      const firstIncomplete = CHAPTER_TITLES.findIndex((_, i) => !res.plan.sections.some((s) => s.chapterNumber === i + 1 && s.content.trim()));
      setActiveChapter(firstIncomplete >= 0 ? firstIncomplete + 1 : 1);
      navigate(`/plans?plan=${id}`);
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setLoadingPlan(false); }
  }, [navigate, toast]);

  useEffect(() => { void loadList(); }, [loadList]);

  const runGeneration = useCallback(async (target: BusinessPlan, force = false) => {
    if (!aiReady) { setError('AI is not configured. Add GEMINI_API_KEY to the server .env file and restart the app. You can still build a non-AI starter plan.'); return; }
    setError(''); setNotice('');
    const controller = new AbortController(); abortRef.current = controller;
    let current = target;
    const existing = new Map(current.sections.map((s) => [s.chapterNumber, s]));
    const todo: number[] = [];
    for (let n = 1; n <= TOTAL; n++) if (force || !existing.get(n)?.content?.trim()) todo.push(n);
    if (todo.length === 0) { toast('All 35 chapters already have content. Use “Regenerate all” to rewrite them.', 'info'); return; }
    const total = todo.length; let done = 0;
    setProgress({ running: true, current: 0, total, chapter: todo[0], label: `Writing Chapter ${todo[0]}: ${CHAPTER_TITLES[todo[0] - 1]}…` });
    try {
      for (const n of todo) {
        setProgress({ running: true, current: done, total, chapter: n, label: `Writing Chapter ${n} of 35: ${CHAPTER_TITLES[n - 1]}…` });
        const res = await api.post(`/api/plans/${target.id}/generate-chapter`, { chapterNumber: n }, { signal: controller.signal });
        current = res.plan;
        setPlan(res.plan); setActiveChapter(n); done += 1;
        setProgress({ running: true, current: done, total, chapter: n, label: `Chapter ${n} saved: ${CHAPTER_TITLES[n - 1]}` });
      }
      setNotice(`Plan complete: ${done} chapter${done === 1 ? '' : 's'} written by AI. Review, edit and validate every assumption before acting.`);
      await loadList();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AI_CANCELLED') { setNotice(`Generation cancelled after ${done} of ${total} chapters. Saved chapters are kept.`); await loadList(); }
      else { setError(errorMessage(err)); await loadList(); }
    } finally { setProgress({ running: false, current: done, total, chapter: 0, label: '' }); abortRef.current = null; await refreshAiStatus(); }
  }, [aiReady, loadList, refreshAiStatus, toast]);

  // Open or create a plan from query parameters.
  useEffect(() => {
    if (loading) return;
    const key = route.query.toString();
    const planId = route.query.get('plan');
    const ideaId = route.query.get('idea');
    if (planId) { if (plan?.id !== planId && !loadingPlan && autoRef.current !== key) { autoRef.current = key; void openPlan(planId); } return; }
    if (ideaId && autoRef.current !== key) {
      autoRef.current = key;
      void (async () => {
        setLoadingPlan(true); setError(''); setNotice('');
        try {
          const res = await api.post('/api/plans', { ideaId, mode: 'ai' });
          editedSections.current = new Set(res.plan.sections.filter((s: PlanSection) => s.source === 'edited').map((s: PlanSection) => s.chapterNumber));
          setPlan(res.plan); setActiveChapter(1);
          navigate(`/plans?plan=${res.plan.id}`);
          await loadList();
          if (!res.existing && aiReady && !res.plan.sections.length) { toast('Creating a new plan. AI generation starts automatically.'); void runGeneration(res.plan, false); }
          else if (res.existing) toast('You already have a plan for this business. Opened the existing plan.', 'info');
        } catch (err) { toast(errorMessage(err), 'error'); } finally { setLoadingPlan(false); }
      })();
    }
  }, [route.query.toString(), loading, loadingPlan, plan?.id, aiReady, openPlan, navigate, loadList, runGeneration, toast]);

  async function createPlan(mode: 'ai' | 'template') {
    if (!pickIdea) return;
    setCreating(true); setError(''); setNotice('');
    try {
      const res = await api.post('/api/plans', { ideaId: pickIdea, mode: mode === 'template' ? 'template' : 'ai' });
      editedSections.current = new Set();
      setPlan(res.plan);
      navigate(`/plans?plan=${res.plan.id}`);
      await loadList();
      if (mode === 'template') { setNotice('Starter plan built from the opportunity profile. It is labeled as a template, not AI-generated.'); setActiveChapter(1); }
      else if (res.existing) { setNotice('Existing plan opened. Use “Generate missing chapters” to continue.'); setActiveChapter(1); }
      else { setActiveChapter(1); void runGeneration(res.plan, false); }
    } catch (err) { setError(errorMessage(err)); } finally { setCreating(false); }
  }

  async function buildStarter() {
    if (!plan) return;
    abortRef.current?.abort();
    setConfirmStarter(false); setStarterBusy(true); setError(''); setNotice('');
    try {
      const res = await api.post(`/api/plans/${plan.id}/generate-template`);
      editedSections.current = new Set();
      setPlan(res.plan); setActiveChapter(1); setEditMode(false); setNotice('Non-AI starter plan built: 35 chapters from the business profile and financial model. Every chapter is editable.');
      await loadList();
    } catch (err) { setError(errorMessage(err)); } finally { setStarterBusy(false); }
  }

  async function regenerateChapter(n: number) {
    if (!plan || progress.running) return;
    if (!aiReady) { setError('AI is not configured. Add a server key to regenerate chapters with AI.'); return; }
    setError(''); setNotice(''); const controller = new AbortController(); abortRef.current = controller;
    setProgress({ running: true, current: 0, total: 1, chapter: n, label: `Regenerating Chapter ${n}: ${CHAPTER_TITLES[n - 1]}…` });
    try {
      const res = await api.post(`/api/plans/${plan.id}/generate-chapter`, { chapterNumber: n }, { signal: controller.signal });
      setPlan(res.plan); editedSections.current.delete(n); setNotice(`Chapter ${n} regenerated by AI.`); await loadList();
    } catch (err) { setError(errorMessage(err)); } finally { setProgress({ running: false, current: 0, total: 0, chapter: 0, label: '' }); abortRef.current = null; await refreshAiStatus(); }
  }
  function cancelGeneration() { abortRef.current?.abort(); }

  function beginEdit() { if (!activeSection) return; setEditText(activeSection.content); setEditMode(true); }
  async function saveEdit() {
    if (!plan) return;
    setSavingEdit(true);
    try {
      const res = await api.patch(`/api/plans/${plan.id}`, { sections: [{ chapterNumber: activeChapter, content: editText }] });
      setPlan(res.plan); editedSections.current.add(activeChapter); setEditMode(false); setNotice(`Chapter ${activeChapter} saved as edited.`); await loadList();
    } catch (err) { setError(errorMessage(err)); } finally { setSavingEdit(false); }
  }
  async function deletePlan() {
    if (!plan) return;
    try { await api.del(`/api/plans/${plan.id}`); setConfirmDelete(false); setPlan(null); navigate('/plans'); await loadList(); toast('Business plan deleted.'); } catch (err) { toast(errorMessage(err), 'error'); }
  }

  const sectionsByNum = useMemo(() => new Map((plan?.sections ?? []).map((s) => [s.chapterNumber, s])), [plan]);
  const activeSection = sectionsByNum.get(activeChapter);
  const completedCount = CHAPTER_TITLES.filter((_, i) => sectionsByNum.get(i + 1)?.content?.trim()).length;

  function buildExport(): ExportDoc {
    if (!plan) throw new Error('No plan');
    const sections = CHAPTER_TITLES.map((title, i) => { const s = sectionsByNum.get(i + 1); return s?.content?.trim() ? { heading: `${i + 1}. ${title}`, content: s.content } : null; }).filter(Boolean) as { heading: string; content: string }[];
    return {
      title: plan.title, subtitle: `Business plan for ${plan.ideaName} · ${completedCount} of 35 chapters · sources: AI-generated, template and edited content`,
      meta: [{ label: 'Business', value: plan.ideaName }, { label: 'Chapters', value: `${completedCount} of 35` }, { label: 'Plan updated', value: new Date(plan.updatedAt).toLocaleDateString() }, { label: 'Generated by', value: 'CashFlow AI' }],
      sections,
      limitations: ['Financial figures, scores, market descriptions and validation results in this plan are planning estimates and assumptions, not verified market research, legal, tax or investment advice.', 'AI-generated chapters can contain mistakes. Review every number, claim, template and legal reference before use.', 'No income or business result is guaranteed. Validate demand with real customers before spending significantly.'],
    };
  }
  async function doExport(kind: string) {
    if (!plan) return;
    try {
      const doc = buildExport();
      if (kind === 'pdf') await downloadPdf(doc); else if (kind === 'docx') await downloadDocx(doc); else if (kind === 'xlsx') await downloadXlsx(doc); else if (kind === 'csv') downloadCsv(doc); else if (kind === 'md') downloadMarkdown(doc); else if (kind === 'txt') downloadText(doc);
      toast(`Exported ${kind.toUpperCase()} document.`);
    } catch (err) { toast(`Export failed: ${errorMessage(err)}`, 'error'); }
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Business Plan Generator" title={plan ? 'Your 35-chapter business plan' : 'Turn an opportunity into an executable plan'} subtitle="AI writes long plans one chapter at a time so no response gets cut off. Every chapter is saved as it completes, editable, and linked to its business idea." actions={plan ? <><button type="button" className="btn btn-ghost" onClick={() => { abortRef.current?.abort(); setPlan(null); setEditMode(false); setError(''); setNotice(''); navigate('/plans'); }}><ChevronLeft size={15} />All plans</button><details className="export-menu no-print"><summary className="btn btn-secondary"><Download size={15} />Export</summary><div className="export-dropdown"><button type="button" onClick={() => doExport('pdf')}>PDF (formatted, page numbers)</button><button type="button" onClick={() => doExport('docx')}>DOCX (Word)</button><button type="button" onClick={() => doExport('xlsx')}>XLSX (Excel)</button><button type="button" onClick={() => doExport('csv')}>CSV</button><button type="button" onClick={() => doExport('md')}>Markdown</button><button type="button" onClick={() => doExport('txt')}>Plain text</button><button type="button" onClick={() => window.print()}>Print</button><button type="button" onClick={async () => { const doc = buildExport(); const text = [doc.title, '', ...doc.sections.map((s) => `## ${s.heading}\n\n${s.content}`)].join('\n\n'); await navigator.clipboard?.writeText(text).catch(() => undefined); toast('Copied plan to clipboard.'); }}>Copy all to clipboard</button></div></details><button type="button" className="icon-btn" title="Delete plan" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /></button></> : undefined} />

      {!plan && <>
        <section className="card plan-create-card">
          <div className="card-head"><div><h3><Wand2 size={18} />Create a new business plan</h3><p className="muted small">Choose an opportunity. AI mode writes 35 detailed chapters one by one. Starter mode builds a full editable outline from the stored profile and finance model without calling AI.</p></div></div>
          <div className="plan-create-row">
            <label className="field"><span>Business opportunity</span><select value={pickIdea} onChange={(e) => setPickIdea(e.target.value)}>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
            <div className="plan-create-actions"><button type="button" className="btn btn-primary" onClick={() => void createPlan('ai')} disabled={creating || !pickIdea} title={!aiReady ? 'AI is not configured. You can create the plan and build a starter outline.' : ''}>{creating ? <span className="spinner spinner-sm" /> : <Wand2 size={16} />}Generate Full Business Plan (AI)</button><button type="button" className="btn btn-secondary" onClick={() => void createPlan('template')} disabled={creating || !pickIdea}><FileText size={16} />Build Starter Plan (non-AI)</button></div>
          </div>
          {!aiReady && <AiSetupNotice compact />}
          {error && <ErrorBanner message={error} />}
        </section>
        <div className="section-head"><div><h2>Your plans</h2><p className="muted">{planList.length} saved {planList.length === 1 ? 'plan' : 'plans'}</p></div></div>
        {planList.length === 0 ? <EmptyState icon={<BookOpen size={26} />} title="No business plans yet" text="Pick an opportunity above to create your first plan. You can start with AI or with the non-AI starter outline." /> : <div className="plan-library">{planList.map((p) => <button type="button" key={p.id} className="plan-library-card" onClick={() => void openPlan(p.id)}><div className="row-gap wrap"><Badge tone={p.sources.includes('ai') ? 'blue' : 'neutral'}>{p.sources.includes('ai') ? 'AI-written' : 'Starter template'}</Badge><Badge tone={p.sectionCount >= 35 ? 'emerald' : 'amber'}>{p.sectionCount}/35 chapters</Badge></div><strong>{p.title}</strong><span className="small muted">{p.ideaName}</span><div className="progress"><div className="progress-fill" style={{ width: `${(p.sectionCount / 35) * 100}%` }} /></div><span className="small muted">Updated {new Date(p.updatedAt).toLocaleString()}</span></button>)}</div>}
      </>}

      {plan && <>
        <section className="card plan-control-card">
          <div className="plan-control-top">
            <div><div className="row-gap wrap"><Badge tone={plan.sections.some((s) => s.source === 'ai') ? 'blue' : 'neutral'}>{plan.sections.some((s) => s.source === 'ai') ? 'AI-generated sections' : 'Starter template'}</Badge><Badge tone={completedCount === 35 ? 'emerald' : 'amber'}>{completedCount} of 35 chapters written</Badge></div><h2>{plan.title}</h2><p className="muted small">Plan ID {plan.id.slice(-8)} · updated {new Date(plan.updatedAt).toLocaleString()} · linked to <button type="button" className="link-btn" onClick={() => navigate(`/idea/${plan.ideaId}`)}>{plan.ideaName}</button></p></div>
            <div className="plan-control-actions">
              {progress.running ? <button type="button" className="btn btn-danger" onClick={cancelGeneration}><Square size={15} />Cancel generation</button> : <>
                <button type="button" className="btn btn-primary" onClick={() => void runGeneration(plan, false)} disabled={!aiReady || starterBusy || completedCount === 35} title={!aiReady ? 'Add an AI key in .env to generate chapters with AI' : undefined}><Play size={15} />{completedCount === 0 ? 'Generate Full Business Plan' : completedCount < 35 ? `Generate missing chapters (${35 - completedCount})` : 'Plan complete'}</button>
                <button type="button" className="btn btn-secondary" onClick={() => void runGeneration(plan, true)} disabled={!aiReady || starterBusy} title="Rewrite all chapters with AI. This replaces content, including edits."><RefreshCw size={15} />Regenerate all</button>
                <button type="button" className="btn btn-secondary" onClick={() => completedCount > 0 && !starterBusy ? setConfirmStarter(true) : void buildStarter()} disabled={starterBusy}>{starterBusy ? <span className="spinner spinner-sm" /> : <FileText size={15} />}Build starter outline (non-AI)</button>
              </>}
            </div>
          </div>
          {progress.running && <div className="plan-progress"><div className="progress-head"><span><Loader2 size={15} className="spin" /> {progress.label}</span><strong>{progress.current}/{progress.total} chapters</strong></div><div className="progress"><div className="progress-fill blue" style={{ width: `${progress.total ? (progress.current / progress.total) * 100 : 3}%`, transition: 'width .3s' }} /></div><p className="small muted">Each chapter is saved immediately. You may cancel at any time; completed chapters stay in the plan. Requests used this month: {aiStatus?.monthlyUsed ?? 0}/{aiStatus?.monthlyLimit ?? 500}.</p></div>}
          {!aiReady && <AiSetupNotice compact />}
          {error && <ErrorBanner message={error} onRetry={completedCount < 35 && aiReady ? () => void runGeneration(plan, false) : undefined} />}
          {notice && <div className="alert alert-success"><CheckCircle2 size={16} /><span>{notice}</span></div>}
        </section>

        <div className="plan-workspace">
          <aside className="card plan-toc">
            <div className="card-head"><div><h3><BookOpen size={17} />Chapters</h3><p className="muted small">Click a chapter to read it.</p></div></div>
            <div className="plan-toc-list">{CHAPTER_TITLES.map((title, i) => { const n = i + 1; const s = sectionsByNum.get(n); const has = Boolean(s?.content?.trim()); const isEdited = s?.source === 'edited'; return <button type="button" key={n} className={`plan-toc-item ${activeChapter === n ? 'active' : ''}`} onClick={() => { setActiveChapter(n); setEditMode(false); }}><span className={`toc-dot ${has ? 'done' : ''} ${s?.source === 'ai' && has ? 'ai' : ''}`}>{has ? (isEdited ? <Edit3 size={10} /> : <CheckCircle2 size={12} />) : <Circle size={9} />}</span><span className="toc-num">{n}</span><span className="toc-title">{title}</span>{s?.source === 'ai' && has && <span className="toc-ai">AI</span>}{isEdited && <span className="toc-edit">Edited</span>}</button>; })}</div>
          </aside>
          <section className="card plan-reader">
            <div className="plan-reader-head">
              <div><div className="eyebrow">Chapter {activeChapter} of 35</div><h2>{CHAPTER_TITLES[activeChapter - 1]}</h2>{activeSection && <div className="row-gap wrap"><Badge tone={activeSection.source === 'ai' ? 'blue' : activeSection.source === 'edited' ? 'amber' : 'neutral'}>{activeSection.source === 'ai' ? 'AI-generated · review before use' : activeSection.source === 'edited' ? 'Edited by you' : activeSection.source === 'template' ? 'Non-AI starter template' : 'Not written yet'}</Badge></div>}</div>
              <div className="row-gap no-print">{activeSection?.content?.trim() && !editMode && <><CopyButton text={activeSection.content} label="Copy chapter" /><button type="button" className="btn btn-secondary btn-sm" onClick={beginEdit}><Edit3 size={14} />Edit</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => void regenerateChapter(activeChapter)} disabled={!aiReady || progress.running} title={!aiReady ? 'AI not configured' : 'Regenerate this chapter with AI'}><RefreshCw size={14} />Regenerate chapter</button></>}</div>
            </div>
            {editMode ? <div className="plan-editor"><textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={28} spellCheck={false} /><div className="row-gap"><button type="button" className="btn btn-primary" onClick={() => void saveEdit()} disabled={savingEdit}>{savingEdit ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save chapter</button><button type="button" className="btn btn-secondary" onClick={() => setEditMode(false)} disabled={savingEdit}><X size={15} />Cancel</button></div></div>
              : activeSection?.content?.trim() ? <Markdown content={activeSection.content} /> : <EmptyState icon={<FileText size={24} />} title={`Chapter ${activeChapter} is not written yet`} text={aiReady ? 'Generate the full plan, generate missing chapters, or regenerate just this chapter.' : 'AI is not configured. Build the non-AI starter outline to fill all 35 chapters from the business profile.'} action={aiReady ? <button type="button" className="btn btn-primary" onClick={() => void regenerateChapter(activeChapter)} disabled={progress.running}><Wand2 size={15} />Write this chapter with AI</button> : <button type="button" className="btn btn-primary" onClick={() => void buildStarter()} disabled={starterBusy}><FileText size={15} />Build starter outline</button>} />}
            {!editMode && activeSection?.content?.trim() && <div className="plan-reader-foot no-print"><CopyButton text={activeSection.content} label="Copy chapter" /><span className="small muted">Long plans use 1 AI request per chapter. Cancelled or failed chapters are not marked complete.</span></div>}
          </section>
        </div>
      </>}

      {confirmStarter && <ConfirmDialog title="Replace plan content with starter outline?" message="This overwrites AI-written and edited chapters with the non-AI starter template built from the business profile. Export your current plan first if you want to keep it." confirmLabel="Build starter outline" tone="primary" onConfirm={() => void buildStarter()} onClose={() => setConfirmStarter(false)} busy={starterBusy} />}
      {confirmDelete && <ConfirmDialog title="Delete this business plan?" message="This removes the plan and all 35 chapters from your workspace. The business idea and any project remain." confirmLabel="Delete plan" onConfirm={() => void deletePlan()} onClose={() => setConfirmDelete(false)} />}
      {loadingPlan && !plan && <LoadingBlock label="Opening plan…" />}
    </div>
  );
}
