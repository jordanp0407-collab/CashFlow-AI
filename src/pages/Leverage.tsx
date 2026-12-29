import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, Copy, Download, FileText, ListOrdered, Save, Users, Wallet } from 'lucide-react';
import { useApp } from '../state';
import type { Role } from '../types';
import { api, errorMessage } from '../lib/api';
import { Badge, CopyButton, EmptyState, ErrorBanner, InfoNote, LoadingBlock, Markdown, PageHeader, Tabs } from '../components/ui';
import { downloadDocx, downloadMarkdown, downloadPdf, type ExportDoc } from '../lib/export';

export function Leverage() {
  const { ideas, savedIds, route, toast } = useApp();
  const queryIdea = route.query.get('idea');
  const projectId = route.query.get('project');
  const initial = ideas.find((i) => i.id === queryIdea) || ideas.find((i) => savedIds.includes(i.id)) || ideas[0];
  const [ideaId, setIdeaId] = useState(initial?.id ?? '');
  const [roles, setRoles] = useState<Role[]>([]);
  const [docTypes, setDocTypes] = useState<{ key: string; label: string }[]>([]);
  const [notes, setNotes] = useState('');
  const [savedNotes, setSavedNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('roles');
  const [openRole, setOpenRole] = useState<string | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [roleId, setRoleId] = useState('');
  const [docType, setDocType] = useState('job_description');
  const [doc, setDoc] = useState<{ title: string; content: string } | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const idea = ideas.find((i) => i.id === ideaId);

  async function load(id: string) {
    if (!id) return; setLoading(true); setError('');
    try {
      const res = await api.get(`/api/ideas/${id}/leverage`);
      setRoles(res.roles); setDocTypes(res.docTypes); setNotes(res.notes ?? ''); setSavedNotes(res.notes ?? '');
      setRoleId(res.roles.find((r: Role) => r.type !== 'Owner')?.id ?? res.roles[0]?.id ?? '');
      setOpenRole(res.roles.find((r: Role) => r.type !== 'Owner')?.id ?? res.roles[0]?.id ?? null);
      setDoc(null);
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }
  useEffect(() => { if (ideaId) void load(ideaId); }, [ideaId]);
  useEffect(() => { if (queryIdea && ideas.some((i) => i.id === queryIdea)) setIdeaId(queryIdea); }, [queryIdea, ideas]);

  const ordered = useMemo(() => [...roles].sort((a, b) => a.priority - b.priority), [roles]);
  const summary = useMemo(() => ({ paid: roles.reduce((s, r) => s + Number(r.monthlyCost || 0), 0), hours: roles.reduce((s, r) => s + Number(r.hours || 0), 0), owner: roles.find((r) => r.type === 'Owner') }), [roles]);

  async function saveNotes() {
    setSavingNotes(true);
    try { await api.put(`/api/ideas/${ideaId}/leverage`, { notes }); setSavedNotes(notes); toast('Leverage notes saved.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setSavingNotes(false); }
  }
  async function generateDoc(save = false) {
    if (!roleId) return;
    save ? setSavingDoc(true) : setDocLoading(true);
    try {
      const res = await api.post(`/api/ideas/${ideaId}/leverage/doc`, { roleId, docType, save, projectId: projectId || undefined });
      setDoc({ title: res.title, content: res.content });
      toast(save ? 'Document generated and saved to your workspace.' : 'Document generated from the role template.');
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setDocLoading(false); setSavingDoc(false); }
  }
  function rolePlanDoc(): ExportDoc {
    return {
      title: `${idea?.name ?? 'Business'} — Human Leverage Plan`, subtitle: `${roles.length} roles · hiring order, responsibilities, costs and quality controls`,
      meta: [{ label: 'Business', value: idea?.name ?? '' }, { label: 'Roles', value: String(roles.length) }, { label: 'Estimated monthly team cost', value: `$${summary.paid.toLocaleString()}` }, { label: 'Estimated monthly team hours', value: `${summary.hours}` }],
      sections: [
        { heading: 'Hiring order', content: ordered.map((r, i) => `${i + 1}. **${r.position}** (${r.type}) — $${r.monthlyCost.toLocaleString()}/mo, ${r.hours} hrs/mo. First focus: ${r.responsibilities[0]}`).join('\n') },
        ...ordered.map((r, i) => ({ heading: `${i + 1}. ${r.position} (${r.type})`, content: `- **Priority:** ${r.priority}\n- **Hours per month:** ${r.hours}\n- **Hourly cost:** $${r.hourlyCost.toLocaleString()}\n- **Monthly cost:** $${r.monthlyCost.toLocaleString()}\n\n**Responsibilities**\n${r.responsibilities.map((x) => `- ${x}`).join('\n')}\n\n**Required skills**\n${r.skills.map((x) => `- ${x}`).join('\n')}\n\n**Training:** ${r.training}\n\n**Expectations:** ${r.expectations}\n\n**Quality control:** ${r.qualityControl}` })),
        ...(notes.trim() ? [{ heading: 'Your notes', content: notes }] : []),
      ],
      limitations: ['Roles, costs and hours are planning estimates based on the business profile, not salary benchmarks.', 'Do not delegate legal, tax, medical or final payment decisions without a qualified professional.', 'Check local employment, contractor and data-protection rules before hiring.'],
    };
  }
  function docExport(kind: 'md' | 'pdf' | 'docx') {
    if (!doc) return;
    const d: ExportDoc = { title: doc.title, sections: [{ heading: doc.title, content: doc.content }], limitations: ['Template-generated from role and business data. Replace all placeholders and have agreements reviewed by a qualified professional before use.'] };
    if (kind === 'md') downloadMarkdown(d); else if (kind === 'pdf') void downloadPdf(d).catch((err) => toast(errorMessage(err), 'error')); else void downloadDocx(d).catch((err) => toast(errorMessage(err), 'error'));
  }

  const changed = notes !== savedNotes;

  return (
    <div className="page">
      <PageHeader eyebrow="Human Leverage Planner" title="Build a team around repeatable work" subtitle="See which roles to hire, in what order, what each costs, what they own and how you will keep quality high. Role plans are planning models, not salary benchmarks." actions={<><label className="compact-field"><span>Business</span><select value={ideaId} onChange={(e) => setIdeaId(e.target.value)}>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label><button type="button" className="btn btn-secondary" onClick={() => void downloadPdf(rolePlanDoc()).catch((err) => toast(errorMessage(err), 'error'))}><Download size={15} />Export PDF</button><button type="button" className="btn btn-secondary" onClick={() => void downloadDocx(rolePlanDoc()).catch((err) => toast(errorMessage(err), 'error'))}>DOCX</button></>} />

      {error && <ErrorBanner message={error} onRetry={() => void load(ideaId)} />}
      {loading ? <LoadingBlock label="Building the leverage plan…" /> : <>
        <div className="output-grid automation-stats">
          <div className="output-card tone-blue"><span>Roles in the plan</span><strong>{roles.length}</strong><small>{ordered.filter((r) => r.type !== 'Owner').length} delegable roles + owner</small></div>
          <div className="output-card tone-amber"><span>Estimated team cost</span><strong>${summary.paid.toLocaleString()}/mo</strong><small>If every non-owner role is filled</small></div>
          <div className="output-card tone-violet"><span>Estimated team hours</span><strong>{summary.hours} hrs/mo</strong><small>All roles including owner time</small></div>
          <div className="output-card tone-emerald"><span>Suggested first hire</span><strong>{ordered.find((r) => r.type !== 'Owner')?.position.split(' ').slice(0, 3).join(' ') ?? 'Owner only'}</strong><small>{ordered.find((r) => r.type !== 'Owner')?.type ?? 'No hire yet'}</small></div>
        </div>
        <Tabs active={tab} onChange={setTab} tabs={[{ key: 'roles', label: 'Roles & delegation' }, { key: 'docs', label: 'Documents & SOPs' }, { key: 'notes', label: 'My delegation notes' }]} />

        {tab === 'roles' && <>
          <InfoNote tone="info"><strong>How to read this:</strong> Each role has responsibilities, skills, hours, cost, training, expectations and quality control. Fill roles in priority order only when revenue covers the cost. The owner keeps pricing, cash flow, key relationships and final quality decisions.</InfoNote>
          <section className="card hiring-order-card"><div className="card-head"><div><h3><ListOrdered size={17} />Suggested hiring and delegation order</h3><p className="muted small">Start at the top. Delegate work that repeats weekly and has a clear checklist.</p></div></div><div className="hiring-order">{[...ordered].map((r, i) => <div key={r.id} className={`hiring-step ${r.type === 'Owner' ? 'owner' : ''}`}><span className="hiring-step-num">{r.type === 'Owner' ? 'You' : i + 1}</span><div><strong>{r.position}</strong><span className="small muted">{r.type} · {r.hours} hrs/mo · ${r.monthlyCost.toLocaleString()}/mo</span></div>{r.type !== 'Owner' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setRoleId(r.id); setOpenRole(r.id); setTab('docs'); }}>Create documents <ArrowRight size={13} /></button>}</div>)}</div></section>
          <div className="section-head"><div><h2>Role profiles</h2><p className="muted">Open a role to see its full scope. Use “Create documents” to build hiring and onboarding templates for that role.</p></div></div>
          <div className="automation-list">{ordered.map((r) => { const open = openRole === r.id; return <article key={r.id} className={`card automation-card ${open ? 'open' : ''}`}><div className="automation-head"><button type="button" className="automation-main" onClick={() => setOpenRole(open ? null : r.id)} aria-expanded={open}><span className="automation-icon"><Users size={18} /></span><span><span className="row-gap wrap"><Badge tone={r.type === 'Owner' ? 'emerald' : r.type === 'Virtual Assistant' || r.type === 'Freelancer' || r.type === 'Contractor' ? 'blue' : 'violet'}>{r.type}</Badge><Badge tone="neutral">Priority {r.priority}</Badge></span><strong>{r.position}</strong><small className="muted">{r.hours} hrs/month · ${r.hourlyCost.toLocaleString()}/hr · ${r.monthlyCost.toLocaleString()}/month</small></span></button><ChevronDown size={18} className="accordion-chevron" /></div>{open && <div className="automation-body"><div className="automation-detail-grid"><div className="detail-block detail-block-wide"><h4>Responsibilities</h4><ul className="step-list">{r.responsibilities.map((x) => <li key={x}>{x}</li>)}</ul></div><div className="detail-block"><h4>Required skills</h4><div className="chip-row">{r.skills.map((x) => <Badge key={x} tone="blue">{x}</Badge>)}</div></div><div className="detail-block"><h4>Cost model</h4><p><strong>${r.hourlyCost.toLocaleString()}/hr</strong> × {r.hours} hrs/month = <strong>${r.monthlyCost.toLocaleString()}/month</strong>. {r.type === 'Owner' ? 'Owner time has opportunity cost but no cash wage in this model.' : 'Add payroll taxes and benefits where they apply.'}</p></div><div className="detail-block"><h4>Training plan</h4><p>{r.training}</p></div><div className="detail-block"><h4>Expectations</h4><p>{r.expectations}</p></div><div className="detail-block"><h4>Quality control</h4><p>{r.qualityControl}</p></div></div><div className="automation-foot"><span className="small muted"><Wallet size={13} /> Planning estimate only. Validate rates in your local market.</span><button type="button" className="btn btn-secondary btn-sm" onClick={() => { setRoleId(r.id); setTab('docs'); }}><FileText size={14} />Create documents for this role</button></div></div>}</article>; })}</div>
        </>}

        {tab === 'docs' && <div className="two-col">
          <section className="card"><div className="card-head"><div><h3><FileText size={17} />Document generator</h3><p className="muted small">Template-generated from the role profile and business data. Not AI. Edit all placeholders before use.</p></div></div><div className="form-stack"><label className="field"><span>Role</span><select value={roleId} onChange={(e) => setRoleId(e.target.value)}>{ordered.map((r) => <option key={r.id} value={r.id}>{r.position} ({r.type})</option>)}</select></label><label className="field"><span>Document type</span><select value={docType} onChange={(e) => setDocType(e.target.value)}>{docTypes.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}</select></label><div className="row-gap wrap"><button type="button" className="btn btn-primary" onClick={() => void generateDoc(false)} disabled={docLoading || !roleId}>{docLoading ? <span className="spinner spinner-sm" /> : <FileText size={15} />}Generate document</button><button type="button" className="btn btn-secondary" onClick={() => void generateDoc(true)} disabled={savingDoc || !roleId}>{savingDoc ? <span className="spinner spinner-sm" /> : <Save size={15} />}Generate & save to workspace</button></div></div><InfoNote tone="warn">These are ready-to-edit templates, not legal advice. Have employment contracts, contractor agreements and data-handling terms reviewed by a qualified professional in your area.</InfoNote></section>
          <section className="card"><div className="card-head"><div><h3>{doc ? doc.title : 'Generated document'}</h3><p className="muted small">{doc ? 'Review, edit and download.' : 'Choose a role and type on the left, then generate.'}</p></div>{doc && <Badge tone="amber">Template</Badge>}</div>{doc ? <><Markdown content={doc.content} /><div className="row-gap wrap" style={{ marginTop: 16 }}><CopyButton text={doc.content} label="Copy document" /><button type="button" className="btn btn-secondary btn-sm" onClick={() => docExport('pdf')}><Download size={14} />PDF</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => docExport('docx')}>DOCX</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => docExport('md')}>Markdown</button></div></> : <EmptyState icon={<FileText size={24} />} title="No document generated yet" text="Pick a role such as a Virtual Assistant or Freelancer, choose the document type and generate a template." />}</section>
        </div>}

        {tab === 'notes' && <section className="card"><div className="card-head"><div><h3>Delegation notes for {idea?.name}</h3><p className="muted small">Record who owns what, handover dates, access given and training progress. Saved to your account.</p></div></div><textarea rows={14} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Example: VA starts Sept 1 on inbox triage. SOP recorded. Owner keeps pricing and refunds. Check scorecard every Friday." /><div className="row-gap" style={{ marginTop: 12 }}><button type="button" className="btn btn-primary" onClick={() => void saveNotes()} disabled={savingNotes || !changed}>{savingNotes ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save notes</button>{changed && <span className="small muted">Unsaved changes</span>}{!changed && notes && <span className="small muted">Saved</span>}</div></section>}
      </>}
    </div>
  );
}
