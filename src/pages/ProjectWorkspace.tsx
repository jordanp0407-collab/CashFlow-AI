import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Bot, BrainCircuit, CalendarClock, CheckCircle2, Circle, ClipboardList, DollarSign, Download, Edit3, FileText, Flag, ListChecks, Megaphone, Plus, RefreshCw, Save, Search, Target, Trash2, TrendingUp, Users, Wallet, X } from 'lucide-react';
import { useApp } from '../state';
import { api, errorMessage } from '../lib/api';
import { formatMoney, formatPct } from '../lib/finance';
import { Badge, ConfirmDialog, CopyButton, EmptyState, ErrorBanner, InfoNote, LoadingBlock, Tabs } from '../components/ui';
import { downloadMarkdown } from '../lib/export';

const STATUSES = ['Researching', 'Validating', 'Planning', 'Building', 'Pre-Launch', 'Launched', 'Growing', 'Scaling', 'Paused', 'Completed'];
const today = () => new Date().toISOString().slice(0, 10);

export function ProjectWorkspace({ id }: { id: string }) {
  const { navigate, toast } = useApp();
  const [bundle, setBundle] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [meta, setMeta] = useState({ name: '', status: 'Researching', launchDate: '', description: '', notes: '' });
  const [savingMeta, setSavingMeta] = useState(false);
  const [docs, setDocs] = useState<any[]>([]);
  const [taskForm, setTaskForm] = useState({ title: '', description: '', assignee: 'Owner', deadline: '', priority: 'Medium' });
  const [editingTask, setEditingTask] = useState<any>(null);
  const [expenseForm, setExpenseForm] = useState({ date: today(), category: 'Software', description: '', amount: '' });
  const [revenueForm, setRevenueForm] = useState({ date: today(), customer: '', description: '', amount: '', recurring: false });
  const [milestoneForm, setMilestoneForm] = useState({ title: '', dueDate: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function load() {
    setLoading(true); setError('');
    try {
      const res = await api.get(`/api/projects/${id}`);
      setBundle(res);
      setMeta({ name: res.project.name, status: res.project.status, launchDate: res.project.launchDate ?? '', description: res.project.description ?? '', notes: res.project.notes ?? '' });
      const d = await api.get(`/api/documents?ideaId=${res.project.ideaId}`);
      setDocs(d.documents.filter((x: any) => x.projectId === id || !x.projectId));
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [id]);

  const p = bundle?.project;
  const progress = useMemo(() => {
    if (!p) return { combined: 0, taskPct: 0, checklistPct: 0 };
    const taskPct = p.taskTotal ? Math.round((p.taskDone / p.taskTotal) * 100) : 0;
    const checklistPct = p.checklistTotal ? Math.round((p.checklistDone / p.checklistTotal) * 100) : 0;
    const combined = p.taskTotal + p.checklistTotal > 0 ? Math.round(((p.taskDone + p.checklistDone) / (p.taskTotal + p.checklistTotal)) * 100) : 0;
    return { combined, taskPct, checklistPct };
  }, [p]);
  const money = useMemo(() => {
    const rev = (bundle?.revenues ?? []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
    const exp = (bundle?.expenses ?? []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
    const recurring = (bundle?.revenues ?? []).filter((r: any) => r.recurring).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
    const customers = new Set((bundle?.revenues ?? []).map((r: any) => String(r.customer || '').trim().toLowerCase()).filter(Boolean)).size;
    return { rev, exp, profit: rev - exp, recurring, customers, margin: rev > 0 ? ((rev - exp) / rev) * 100 : 0 };
  }, [bundle]);

  async function saveMeta() {
    setSavingMeta(true); setError('');
    try { const res = await api.patch(`/api/projects/${id}`, meta); setBundle(res); toast('Project details saved.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setSavingMeta(false); }
  }
  async function addTask(e: React.FormEvent) {
    e.preventDefault(); if (!taskForm.title.trim()) return; setBusy(true);
    try { const res = await api.post(`/api/projects/${id}/tasks`, taskForm); setBundle(res); setTaskForm({ title: '', description: '', assignee: 'Owner', deadline: '', priority: 'Medium' }); toast('Task added.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  }
  async function patchTask(taskId: string, patch: any) {
    try { const res = await api.patch(`/api/tasks/${taskId}`, patch); setBundle(res); toast('Task updated.'); return true; }
    catch (err) { toast(errorMessage(err), 'error'); return false; }
  }
  async function deleteTask(taskId: string) { try { setBundle(await api.del(`/api/tasks/${taskId}`)); toast('Task deleted.'); } catch (err) { toast(errorMessage(err), 'error'); } }
  async function saveTaskEdit() { if (!editingTask) return; const ok = await patchTask(editingTask.id, editingTask); if (ok) setEditingTask(null); }
  async function addMoney(kind: 'expenses' | 'revenues', e: React.FormEvent) {
    e.preventDefault(); const form: any = kind === 'expenses' ? expenseForm : revenueForm; setBusy(true);
    try { setBundle(await api.post(`/api/projects/${id}/${kind}`, { ...form, amount: Number(form.amount) })); if (kind === 'expenses') setExpenseForm({ date: today(), category: 'Software', description: '', amount: '' }); else setRevenueForm({ date: today(), customer: '', description: '', amount: '', recurring: false }); toast(kind === 'expenses' ? 'Expense recorded.' : 'Revenue recorded.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  }
  async function deleteMoney(kind: 'expenses' | 'revenues', recordId: string) { try { setBundle(await api.del(`/api/${kind}/${recordId}`)); toast('Record deleted.'); } catch (err) { toast(errorMessage(err), 'error'); } }
  async function addMilestone(e: React.FormEvent) { e.preventDefault(); if (!milestoneForm.title.trim()) return; try { const res = await api.post(`/api/projects/${id}/milestones`, milestoneForm); setBundle(res); setMilestoneForm({ title: '', dueDate: '', notes: '' }); toast('Milestone added.'); } catch (err) { toast(errorMessage(err), 'error'); } }
  async function patchMilestone(mid: string, patch: any) { try { setBundle(await api.patch(`/api/milestones/${mid}`, patch)); } catch (err) { toast(errorMessage(err), 'error'); } }
  async function deleteMilestone(mid: string) { try { setBundle(await api.del(`/api/milestones/${mid}`)); toast('Milestone deleted.'); } catch (err) { toast(errorMessage(err), 'error'); } }
  async function deleteProject() {
    try { await api.del(`/api/projects/${id}`); toast('Project deleted.'); navigate('/projects'); } catch (err) { toast(errorMessage(err), 'error'); }
  }
  async function saveNoteDoc() {
    if (!meta.notes.trim()) { toast('Write a note first.', 'info'); return; }
    try { await api.post('/api/documents', { ideaId: p.ideaId, projectId: id, type: 'project_note', title: `${p.name} — Note ${new Date().toLocaleDateString()}`, content: `# Project note — ${p.name}\n\n${meta.notes}` }); const d = await api.get(`/api/documents?ideaId=${p.ideaId}`); setDocs(d.documents.filter((x: any) => x.projectId === id || !x.projectId)); toast('Note saved as a document.'); } catch (err) { toast(errorMessage(err), 'error'); }
  }
  async function deleteDoc(docId: string) { try { await api.del(`/api/documents/${docId}`); setDocs((prev) => prev.filter((d) => d.id !== docId)); toast('Document deleted.'); } catch (err) { toast(errorMessage(err), 'error'); } }

  if (loading) return <div className="page"><LoadingBlock label="Opening project workspace…" /></div>;
  if (error || !bundle) return <div className="page"><ErrorBanner message={error || 'Project not found.'} onRetry={() => void load()} /><button type="button" className="btn btn-secondary" onClick={() => navigate('/projects')}>Back to projects</button></div>;

  const ideaId = p.ideaId;
  const links = [
    { label: 'Business profile', icon: <Target size={17} />, to: `/idea/${ideaId}` }, { label: 'Business plan', icon: <FileText size={17} />, to: `/plans?idea=${ideaId}` },
    { label: 'Financial model', icon: <TrendingUp size={17} />, to: `/finance?idea=${ideaId}` }, { label: 'Automation plan', icon: <BrainCircuit size={17} />, to: `/automation?idea=${ideaId}&project=${id}` },
    { label: 'Human leverage', icon: <Users size={17} />, to: `/leverage?idea=${ideaId}&project=${id}` }, { label: 'Market research', icon: <Search size={17} />, to: `/research?idea=${ideaId}` },
    { label: 'Launch checklist', icon: <ListChecks size={17} />, to: `/checklist?project=${id}` }, { label: 'Marketing & sales', icon: <Megaphone size={17} />, to: `/marketing/${ideaId}?project=${id}` },
    { label: 'Ask AI Advisor', icon: <Bot size={17} />, to: `/assistant?idea=${ideaId}` },
  ];

  return (
    <div className="page">
      <div className="project-top">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/projects')}>← All projects</button>
        <div className="row-gap"><button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}><RefreshCw size={14} />Refresh</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(true)}><Trash2 size={14} />Delete project</button></div>
      </div>
      <div className="project-header card">
        <div className="project-header-main"><div className="row-gap wrap"><Badge tone={p.status === 'Completed' ? 'emerald' : p.status === 'Paused' ? 'amber' : 'blue'}>{p.status}</Badge><Badge tone="neutral">{p.ideaName}</Badge></div><input className="project-name-input" value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} aria-label="Project name" /></div>
        <div className="project-header-stats"><div><span>Overall progress</span><strong>{progress.combined}%</strong></div><div><span>Revenue recorded</span><strong className="text-emerald">{formatMoney(money.rev, 2)}</strong></div><div><span>Expenses recorded</span><strong className="text-amber">{formatMoney(money.exp, 2)}</strong></div><div><span>Recorded profit</span><strong className={money.profit >= 0 ? 'text-emerald' : 'text-red'}>{formatMoney(money.profit, 2)}</strong></div><div><span>Customers</span><strong>{money.customers}</strong></div></div>
        <div className="progress"><div className="progress-fill" style={{ width: `${progress.combined}%` }} /></div>
        <div className="project-header-controls">
          <label className="field"><span>Status</span><select value={meta.status} onChange={(e) => setMeta({ ...meta, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="field"><span>Launch target</span><input type="date" value={meta.launchDate || ''} onChange={(e) => setMeta({ ...meta, launchDate: e.target.value })} /></label>
          <label className="field project-desc-field"><span>Description</span><input value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></label>
          <button type="button" className="btn btn-primary" onClick={() => void saveMeta()} disabled={savingMeta}>{savingMeta ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save changes</button>
        </div>
      </div>

      <Tabs active={tab} onChange={setTab} tabs={[{ key: 'overview', label: 'Overview' }, { key: 'tasks', label: 'Tasks', count: p.taskTotal }, { key: 'money', label: 'Money & customers' }, { key: 'milestones', label: 'Milestones', count: (bundle.milestones ?? []).length }, { key: 'docs', label: 'Notes & documents', count: docs.length }]} />

      {tab === 'overview' && <>
        <div className="project-progress-grid">
          <div className="card progress-card"><div className="bar-row-head"><span><ClipboardList size={15} /> Launch checklist</span><strong>{p.checklistDone}/{p.checklistTotal} · {progress.checklistPct}%</strong></div><div className="progress"><div className="progress-fill blue" style={{ width: `${progress.checklistPct}%` }} /></div><button type="button" className="link-btn" onClick={() => navigate(`/checklist?project=${id}`)}>Open launch checklist <ArrowUpRight size={13} /></button></div>
          <div className="card progress-card"><div className="bar-row-head"><span><CheckCircle2 size={15} /> Project tasks</span><strong>{p.taskDone}/{p.taskTotal} · {progress.taskPct}%</strong></div><div className="progress"><div className="progress-fill" style={{ width: `${progress.taskPct}%` }} /></div><button type="button" className="link-btn" onClick={() => setTab('tasks')}>Manage tasks <ArrowUpRight size={13} /></button></div>
          <div className="card progress-card"><div className="bar-row-head"><span><DollarSign size={15} /> Recorded money</span><strong>{formatMoney(money.profit, 2)} profit</strong></div><div className="progress"><div className="progress-fill" style={{ width: `${money.rev > 0 ? Math.max(0, Math.min(100, (money.profit / money.rev) * 100)) : 0}%` }} /></div><button type="button" className="link-btn" onClick={() => setTab('money')}>Track expenses and revenue <ArrowUpRight size={13} /></button></div>
          <div className="card progress-card"><div className="bar-row-head"><span><Users size={15} /> Customers recorded</span><strong>{money.customers}</strong></div><div className="progress"><div className="progress-fill" style={{ width: `${Math.min(100, money.customers * 10)}%` }} /></div><span className="small muted">Unique customer names in recorded revenue entries. Recurring recorded: {formatMoney(money.recurring, 2)}.</span></div>
        </div>
        <div className="section-head"><div><h2>Workspace tools for this business</h2><p className="muted">Everything is linked to this project and its business idea.</p></div></div>
        <div className="tool-link-grid">{links.map((l) => <button type="button" key={l.label} className="tool-link-card" onClick={() => navigate(l.to)}><span className="tool-link-icon">{l.icon}</span><strong>{l.label}</strong><ArrowUpRight size={15} /></button>)}</div>
        <InfoNote tone="info"><strong>How progress is calculated:</strong> (completed tasks + completed checklist items) ÷ (all tasks + all checklist items). Money totals come only from expense and revenue records you enter here. They are not connected to your bank or the financial projection model.</InfoNote>
      </>}

      {tab === 'tasks' && <div className="two-col">
        <section className="card">
          <div className="card-head"><div><h3><Plus size={17} />Add a task</h3><p className="muted small">Make it small and actionable. “Send 10 outreach messages” is better than “Do marketing”.</p></div></div>
          <form className="form-stack" onSubmit={addTask}>
            <label className="field"><span>Task title</span><input value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} placeholder="Example: Send 10 personalized outreach messages" required maxLength={180} /></label>
            <label className="field"><span>Description / exact steps (optional)</span><textarea rows={3} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} placeholder="What does done look like?" /></label>
            <div className="form-grid form-grid-2">
              <label className="field"><span>Assignee</span><input value={taskForm.assignee} onChange={(e) => setTaskForm({ ...taskForm, assignee: e.target.value })} placeholder="Owner, VA, contractor…" /></label>
              <label className="field"><span>Deadline</span><input type="date" value={taskForm.deadline} onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })} /></label>
              <label className="field"><span>Priority</span><select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}><option>Low</option><option>Medium</option><option>High</option></select></label>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <span className="spinner spinner-sm" /> : <Plus size={15} />}Add task</button>
          </form>
        </section>
        <section className="card">
          <div className="card-head"><div><h3><ListChecks size={17} />Tasks ({p.taskDone}/{p.taskTotal} complete)</h3><p className="muted small">Click the circle to complete or reopen. Edit to change assignee, deadline or priority.</p></div></div>
          {(bundle.tasks ?? []).length === 0 ? <EmptyState icon={<ListChecks size={22} />} title="No tasks yet" text="Add the next concrete action on the left." /> : <div className="task-list">{(bundle.tasks ?? []).map((t: any) => editingTask?.id === t.id ? (
            <div key={t.id} className="task-row editing"><div className="form-stack"><label className="field"><span>Title</span><input value={editingTask.title} onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })} /></label><label className="field"><span>Description</span><textarea rows={2} value={editingTask.description} onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })} /></label><div className="form-grid form-grid-2"><label className="field"><span>Assignee</span><input value={editingTask.assignee} onChange={(e) => setEditingTask({ ...editingTask, assignee: e.target.value })} /></label><label className="field"><span>Deadline</span><input type="date" value={editingTask.deadline ?? ''} onChange={(e) => setEditingTask({ ...editingTask, deadline: e.target.value || null })} /></label><label className="field"><span>Status</span><select value={editingTask.status} onChange={(e) => setEditingTask({ ...editingTask, status: e.target.value })}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label><label className="field"><span>Priority</span><select value={editingTask.priority} onChange={(e) => setEditingTask({ ...editingTask, priority: e.target.value })}><option>Low</option><option>Medium</option><option>High</option></select></label></div><div className="row-gap"><button type="button" className="btn btn-primary btn-sm" onClick={() => void saveTaskEdit()}><Save size={14} />Save task</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingTask(null)}><X size={14} />Cancel</button></div></div></div>
          ) : (
            <div key={t.id} className={`task-row ${t.status === 'done' ? 'done' : ''}`}>
              <button type="button" className="task-check" onClick={() => void patchTask(t.id, { status: t.status === 'done' ? 'todo' : 'done' })} title={t.status === 'done' ? 'Mark as not done' : 'Mark complete'}>{t.status === 'done' ? <CheckCircle2 size={20} className="text-emerald" /> : t.status === 'in_progress' ? <Circle size={20} className="text-blue" /> : <Circle size={20} />}</button>
              <div className="task-main"><strong>{t.title}</strong>{t.description && <p className="small muted">{t.description}</p>}<div className="row-gap wrap"><Badge tone={t.priority === 'High' ? 'red' : t.priority === 'Medium' ? 'amber' : 'neutral'}>{t.priority}</Badge>{t.status === 'in_progress' && <Badge tone="blue">In progress</Badge>}<span className="small muted">Assigned to {t.assignee} · due {t.deadline || 'no date'}</span></div></div>
              <div className="row-gap"><button type="button" className="icon-btn icon-btn-sm" title="Edit task" onClick={() => setEditingTask({ ...t })}><Edit3 size={14} /></button><button type="button" className="icon-btn icon-btn-sm" title="Delete task" onClick={() => void deleteTask(t.id)}><Trash2 size={14} /></button></div>
            </div>
          ))}</div>}
        </section>
      </div>}

      {tab === 'money' && <>
        <div className="output-grid money-output-grid">
          <div className="output-card tone-emerald"><span>Total revenue recorded</span><strong>{formatMoney(money.rev, 2)}</strong><small>{bundle.revenues.length} entries</small></div>
          <div className="output-card tone-amber"><span>Total expenses recorded</span><strong>{formatMoney(money.exp, 2)}</strong><small>{bundle.expenses.length} entries</small></div>
          <div className={`output-card ${money.profit >= 0 ? 'tone-emerald' : 'tone-red'}`}><span>Recorded profit</span><strong>{formatMoney(money.profit, 2)}</strong><small>Revenue − expenses (cash view)</small></div>
          <div className="output-card tone-blue"><span>Recorded profit margin</span><strong>{formatPct(money.margin, 1)}</strong><small>Recurring recorded: {formatMoney(money.recurring, 2)}</small></div>
        </div>
        <div className="two-col">
          <section className="card"><div className="card-head"><div><h3><Wallet size={17} />Recorded expenses</h3><p className="muted small">Actual cash spent on this project. Keep it separate from projection assumptions.</p></div></div>
            <form className="money-form" onSubmit={(e) => void addMoney('expenses', e)}><input type="date" value={expenseForm.date} onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })} aria-label="Expense date" /><select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })} aria-label="Expense category">{['Software', 'Advertising', 'Contractor', 'AI usage', 'Legal & admin', 'Equipment', 'Other'].map((c) => <option key={c}>{c}</option>)}</select><input placeholder="Description" value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} /><input type="number" min="0.01" step="0.01" placeholder="Amount ($)" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} required /><button type="submit" className="btn btn-primary btn-sm" disabled={busy}><Plus size={14} />Add</button></form>
            {bundle.expenses.length === 0 ? <p className="muted small">No expenses recorded yet. Your first software bill or ad test goes here.</p> : <div className="money-list">{[...bundle.expenses].reverse().map((r: any) => <div key={r.id} className="money-row"><div><strong>{formatMoney(r.amount, 2)}</strong><span className="small muted">{r.date} · {r.category} · {r.description || 'No description'}</span></div><button type="button" className="icon-btn icon-btn-sm" title="Delete expense" onClick={() => void deleteMoney('expenses', r.id)}><Trash2 size={14} /></button></div>)}</div>}
          </section>
          <section className="card"><div className="card-head"><div><h3><TrendingUp size={17} />Recorded revenue</h3><p className="muted small">Actual cash received. Mark subscription or retainer payments as recurring.</p></div></div>
            <form className="money-form" onSubmit={(e) => void addMoney('revenues', e)}><input type="date" value={revenueForm.date} onChange={(e) => setRevenueForm({ ...revenueForm, date: e.target.value })} aria-label="Revenue date" /><input placeholder="Customer / client" value={revenueForm.customer} onChange={(e) => setRevenueForm({ ...revenueForm, customer: e.target.value })} required /><input placeholder="Description" value={revenueForm.description} onChange={(e) => setRevenueForm({ ...revenueForm, description: e.target.value })} /><input type="number" min="0.01" step="0.01" placeholder="Amount ($)" value={revenueForm.amount} onChange={(e) => setRevenueForm({ ...revenueForm, amount: e.target.value })} required /><label className="inline-check"><input type="checkbox" checked={revenueForm.recurring} onChange={(e) => setRevenueForm({ ...revenueForm, recurring: e.target.checked })} />Recurring</label><button type="submit" className="btn btn-primary btn-sm" disabled={busy}><Plus size={14} />Add</button></form>
            {bundle.revenues.length === 0 ? <p className="muted small">No revenue recorded yet. Only enter cash actually received.</p> : <div className="money-list">{[...bundle.revenues].reverse().map((r: any) => <div key={r.id} className="money-row"><div><strong className="text-emerald">{formatMoney(r.amount, 2)}</strong><span className="small muted">{r.date} · {r.customer} · {r.description || 'No description'} {r.recurring ? '· recurring' : ''}</span></div><button type="button" className="icon-btn icon-btn-sm" title="Delete revenue" onClick={() => void deleteMoney('revenues', r.id)}><Trash2 size={14} /></button></div>)}</div>}
          </section>
        </div>
        <InfoNote tone="info">This is a simple cash tracker, not double-entry accounting. Customer count is the number of unique customer names in revenue records. For modeled profit, overhead, tax and break-even, use the <button type="button" className="link-btn" onClick={() => navigate(`/finance?idea=${ideaId}`)}>Financial Projections</button> page.</InfoNote>
      </>}

      {tab === 'milestones' && <div className="two-col">
        <section className="card"><div className="card-head"><div><h3><Flag size={17} />Add a milestone</h3><p className="muted small">Use milestones for real outcomes: first paid pilot, 5 customers, first $1,000 month, first hire.</p></div></div><form className="form-stack" onSubmit={addMilestone}><label className="field"><span>Milestone</span><input value={milestoneForm.title} onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })} placeholder="Example: First paying pilot customer" required maxLength={160} /></label><label className="field"><span>Target date</span><input type="date" value={milestoneForm.dueDate} onChange={(e) => setMilestoneForm({ ...milestoneForm, dueDate: e.target.value })} /></label><label className="field"><span>Notes (optional)</span><textarea rows={2} value={milestoneForm.notes} onChange={(e) => setMilestoneForm({ ...milestoneForm, notes: e.target.value })} /></label><button type="submit" className="btn btn-primary"><Plus size={15} />Add milestone</button></form></section>
        <section className="card"><div className="card-head"><div><h3>Milestones</h3><p className="muted small">Mark done only when the result is real.</p></div></div>{(bundle.milestones ?? []).length === 0 ? <EmptyState icon={<Flag size={22} />} title="No milestones yet" text="Add the first outcome that proves progress." /> : <div className="task-list">{(bundle.milestones ?? []).map((m: any) => <div key={m.id} className={`task-row ${m.status === 'done' ? 'done' : ''}`}><button type="button" className="task-check" onClick={() => void patchMilestone(m.id, { status: m.status === 'done' ? 'pending' : 'done' })}>{m.status === 'done' ? <CheckCircle2 size={20} className="text-emerald" /> : <Circle size={20} />}</button><div className="task-main"><strong>{m.title}</strong>{m.notes && <p className="small muted">{m.notes}</p>}<span className="small muted">Target: {m.dueDate || 'no date'} · {m.status === 'done' ? 'Achieved' : 'Pending'}</span></div><button type="button" className="icon-btn icon-btn-sm" title="Delete milestone" onClick={() => void deleteMilestone(m.id)}><Trash2 size={14} /></button></div>)}</div>}</section>
      </div>}

      {tab === 'docs' && <div className="two-col">
        <section className="card"><div className="card-head"><div><h3><Edit3 size={17} />Project notes</h3><p className="muted small">Autosave is not enabled for notes. Press “Save notes” before leaving this page.</p></div></div><textarea rows={14} value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} placeholder="Call notes, decisions, next steps, customer feedback…" /><div className="row-gap wrap" style={{ marginTop: 12 }}><button type="button" className="btn btn-primary" onClick={() => void saveMeta()} disabled={savingMeta}>{savingMeta ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save notes</button><button type="button" className="btn btn-secondary" onClick={() => void saveNoteDoc()}><FileText size={15} />Save note as document</button></div></section>
        <section className="card"><div className="card-head"><div><h3><FileText size={17} />Saved documents linked to this business</h3><p className="muted small">Marketing assets, leverage documents and notes saved in your workspace. Project-specific documents appear first.</p></div><Badge tone="neutral">{docs.length}</Badge></div>{docs.length === 0 ? <EmptyState icon={<FileText size={22} />} title="No saved documents yet" text="Generate and save marketing content or job descriptions from their tools. They will appear here." action={<button type="button" className="btn btn-secondary" onClick={() => navigate(`/marketing/${ideaId}?project=${id}`)}><Megaphone size={15} />Open Marketing & Sales Generator</button>} /> : <div className="doc-list">{docs.map((d: any) => <details key={d.id} className="doc-item"><summary><div><strong>{d.title}</strong><span className="small muted">{d.type.replace(/_/g, ' ')} · {new Date(d.createdAt).toLocaleString()}{d.projectId === id ? ' · this project' : ' · idea-level'}</span></div><Badge tone="neutral">Open</Badge></summary><div className="doc-body"><pre className="doc-preview">{d.content}</pre><div className="row-gap wrap"><CopyButton text={d.content} label="Copy" /><button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadMarkdown({ title: d.title, sections: [{ heading: d.title, content: d.content }] })}><Download size={14} />Download .md</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => void deleteDoc(d.id)}><Trash2 size={14} />Delete</button></div></div></details>)}</div>}</section>
      </div>}

      {confirmDelete && <ConfirmDialog title="Delete this project?" message="Tasks, recorded expenses and revenue, and milestones will be deleted. The business idea, plans and saved ideas stay." confirmLabel="Delete project" onConfirm={() => void deleteProject()} onClose={() => setConfirmDelete(false)} />}
    </div>
  );
}
