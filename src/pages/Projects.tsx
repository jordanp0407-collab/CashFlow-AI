import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarClock, CheckSquare, ClipboardList, Plus, Rocket, Trash2 } from 'lucide-react';
import { useApp } from '../state';
import { api, errorMessage } from '../lib/api';
import { ConfirmDialog, EmptyState, PageHeader, Badge, LoadingBlock } from '../components/ui';
import { ProjectWorkspace } from './ProjectWorkspace';

export function Projects() {
  const { route, navigate, toast } = useApp();
  const projectId = route.parts[1];
  if (projectId) return <ProjectWorkspace id={projectId} />;
  return <ProjectsList navigate={navigate} toast={toast} />;
}

function ProjectsList({ navigate, toast }: { navigate: (to: string) => void; toast: (m: string, t?: any) => void }) {
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  async function load() { try { const res = await api.get('/api/projects'); setProjects(res.projects); } catch (err) { toast(errorMessage(err), 'error'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, []);
  async function remove() {
    if (!deleting) return; setBusy(true);
    try { await api.del(`/api/projects/${deleting.id}`); toast('Project deleted. The idea and plans remain.'); setDeleting(null); await load(); } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  }

  return (
    <div className="page">
      <PageHeader eyebrow="My Business Projects" title="Launch workspace" subtitle="Turn any opportunity into a project with tasks, launch checklist, budget, revenue, milestones and links to every planning tool." actions={<button type="button" className="btn btn-primary" onClick={() => navigate('/finder')}><Plus size={16} />Start a new project</button>} />
      {loading ? <LoadingBlock label="Loading projects…" /> : projects.length === 0 ? <EmptyState icon={<Rocket size={26} />} title="No business projects yet" text="Open any opportunity and choose “Start Business Project”. The project gets a starter task list, the full 14-phase launch checklist and a workspace for money and milestones." action={<button type="button" className="btn btn-primary" onClick={() => navigate('/finder')}>Find an opportunity</button>} /> : (
        <div className="project-grid">{projects.map((p) => {
          const combined = p.taskTotal + p.checklistTotal > 0 ? Math.round(((p.taskDone + p.checklistDone) / (p.taskTotal + p.checklistTotal)) * 100) : 0;
          const taskPct = p.taskTotal ? Math.round((p.taskDone / p.taskTotal) * 100) : 0;
          return (
            <article key={p.id} className="card project-card">
              <div className="row-gap wrap"><Badge tone={p.status === 'Completed' ? 'emerald' : p.status === 'Paused' ? 'amber' : 'blue'}>{p.status}</Badge><Badge tone="neutral">{combined}% overall</Badge></div>
              <button type="button" className="project-title" onClick={() => navigate(`/projects/${p.id}`)}>{p.name}</button>
              <p className="small muted">{p.description}</p>
              <div className="project-progress-block"><div className="bar-row-head"><span>Tasks</span><strong>{p.taskDone}/{p.taskTotal}</strong></div><div className="progress"><div className="progress-fill" style={{ width: `${taskPct}%` }} /></div><div className="bar-row-head" style={{ marginTop: 10 }}><span>Launch checklist</span><strong>{p.checklistDone}/{p.checklistTotal}</strong></div><div className="progress"><div className="progress-fill blue" style={{ width: `${p.checklistTotal ? (p.checklistDone / p.checklistTotal) * 100 : 0}%` }} /></div></div>
              <div className="project-meta"><span><CalendarClock size={14} />Launch target: {p.launchDate || 'not set'}</span><span><ClipboardList size={14} />Updated {new Date(p.updatedAt).toLocaleDateString()}</span></div>
              <div className="project-card-actions"><button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/projects/${p.id}`)}>Open workspace <ArrowUpRight size={14} /></button><button type="button" className="icon-btn icon-btn-sm" title="Delete project" onClick={() => setDeleting(p)}><Trash2 size={15} /></button></div>
            </article>
          );
        })}</div>
      )}
      {deleting && <ConfirmDialog title="Delete this project?" message={<span>Delete <strong>{deleting.name}</strong>, its tasks, expense and revenue records and milestones? The business idea, plans and saved ideas are not deleted.</span>} confirmLabel="Delete project" onConfirm={() => void remove()} onClose={() => setDeleting(null)} busy={busy} />}
    </div>
  );
}
