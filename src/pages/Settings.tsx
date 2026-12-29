import { useEffect, useMemo, useState } from 'react';
import { BrainCircuit, CheckCircle2, Database, Download, KeyRound, Moon, RotateCcw, Save, Shield, SlidersHorizontal, Sun, Trash2, User, Wallet } from 'lucide-react';
import { useApp, type AppPreferences } from '../state';
import type { Weights, WeightKey } from '../types';
import { DEFAULT_WEIGHTS, WEIGHT_LABELS } from '../lib/scoring';
import { BUSINESS_TYPE_OPTIONS } from '../lib/filters';
import { api, errorMessage } from '../lib/api';
import { Badge, ConfirmDialog, ErrorBanner, InfoNote, PageHeader, Tabs } from '../components/ui';

const BUSINESS_TYPES = BUSINESS_TYPE_OPTIONS.filter((x) => x !== 'All business types');

export function Settings() {
  const { user, preferences, savePreferences, setWeights, resetWeights, theme, toggleTheme, aiStatus, refreshAiStatus, logout, toast, reloadSession } = useApp();
  const [tab, setTab] = useState('account');
  const [prefs, setPrefs] = useState<AppPreferences>({ ...preferences });
  const [weights, setLocalWeights] = useState<Weights>({ ...preferences.weights });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { setPrefs({ ...preferences }); }, [preferences]);
  useEffect(() => { setLocalWeights({ ...preferences.weights }); }, [preferences.weights]);
  useEffect(() => { refreshAiStatus(); }, []);
  useEffect(() => { setLocalWeights({ ...preferences.weights }); }, [tab]);

  const weightSum = WEIGHT_LABELS.reduce((s, w) => s + Math.max(0, Number(weights[w.key] ?? 0)), 0);
  const prefsDirty = JSON.stringify(prefs) !== JSON.stringify(preferences);
  const selectedBusinessTypes = Array.isArray(prefs.businessTypes) ? prefs.businessTypes : [];

  async function saveProfileName() {
    if (name.trim().length < 2) { toast('Name must be at least 2 characters.', 'error'); return; }
    setSavingName(true);
    try { await api.put('/api/profile', { name: name.trim() }); await reloadSession(); toast('Profile name updated.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setSavingName(false); }
  }
  async function changePassword(e: React.FormEvent) {
    e.preventDefault(); setPwError('');
    if (pw.next.length < 8) { setPwError('New password must be at least 8 characters.'); return; }
    if (pw.next !== pw.confirm) { setPwError('The new passwords do not match.'); return; }
    setPwBusy(true);
    try { await api.post('/api/auth/change-password', { currentPassword: pw.current, newPassword: pw.next }); setPw({ current: '', next: '', confirm: '' }); toast('Password changed. Use it the next time you log in.'); }
    catch (err) { setPwError(errorMessage(err)); } finally { setPwBusy(false); }
  }
  async function savePrefs() {
    setSavingPrefs(true);
    try {
      const clean = { ...prefs, budgetMin: Math.max(0, Number(prefs.budgetMin) || 0), budgetMax: Math.max(0, Number(prefs.budgetMax) || 0), overheadMax: Math.max(0, Number(prefs.overheadMax) || 0), revenueTarget: Math.max(0, Number(prefs.revenueTarget) || 0), profitTarget: Math.max(0, Number(prefs.profitTarget) || 0), hoursMax: Math.max(0, Number(prefs.hoursMax) || 0) };
      const ok = await savePreferences(clean); if (ok) { setPrefs(clean); toast('Preferences saved.'); }
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setSavingPrefs(false); }
  }
  async function saveWeightsNow() {
    setSavingWeights(true);
    try {       const ok = await setWeights(weights); if (ok) toast('Scoring weights saved. Opportunity scores update everywhere.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setSavingWeights(false); }
  }
  async function resetWeightsNow() { const ok = await resetWeights(); if (ok) setLocalWeights({ ...DEFAULT_WEIGHTS }); }
  function toggleType(t: string) { setPrefs((p) => { const current = Array.isArray(p.businessTypes) ? p.businessTypes : []; return { ...p, businessTypes: current.includes(t) ? current.filter((x) => x !== t) : [...current, t] }; }); }
  async function exportData() {
    setExporting(true);
    try {
      const res = await fetch('/api/account/export', { credentials: 'include' });
      if (!res.ok) throw new Error(`Export failed (HTTP ${res.status}).`);
      const blob = await res.blob(); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `cashflow-ai-export-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); toast('Data export downloaded as a JSON file.');
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setExporting(false); }
  }
  async function deleteAccount() {
    setDeleteError('');
    if (deleteConfirmText !== 'DELETE') { setDeleteError('Type DELETE in capital letters to confirm.'); return; }
    if (!deletePassword) { setDeleteError('Enter your password.'); return; }
    setDeleting(true);
    try { await api.del('/api/account', { password: deletePassword }); setDeleteOpen(false); toast('Account and all its data were deleted.'); await logout(); }
    catch (err) { setDeleteError(errorMessage(err)); } finally { setDeleting(false); }
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Settings" title="Your account, model and data" subtitle="Control your profile, search preferences, scoring weights, AI setup and private data. Each account sees only its own data." />
      <Tabs active={tab} onChange={setTab} tabs={[{ key: 'account', label: 'Account & appearance' }, { key: 'preferences', label: 'Business preferences' }, { key: 'weights', label: 'Scoring weights' }, { key: 'ai', label: 'AI & data controls' }]} />

      {tab === 'account' && <div className="settings-grid">
        <section className="card"><div className="card-head"><div><h3><User size={17} />Profile</h3><p className="muted small">Your name appears in the workspace greeting.</p></div></div><div className="form-stack"><label className="field"><span>Full name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label><label className="field"><span>Email address</span><input value={user.email} readOnly disabled /><small className="muted field-hint">Email is used for login and cannot be changed here.</small></label><div><button type="button" className="btn btn-primary" onClick={() => void saveProfileName()} disabled={savingName || name.trim() === user.name}>{savingName && <span className="spinner spinner-sm" />}Save profile</button></div></div></section>
        <section className="card"><div className="card-head"><div><h3><KeyRound size={17} />Change password</h3><p className="muted small">Use at least 8 characters. You stay logged in on this device.</p></div></div><form className="form-stack" onSubmit={changePassword}>{pwError && <ErrorBanner message={pwError} />}<label className="field"><span>Current password</span><input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required /></label><label className="field"><span>New password</span><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" minLength={8} required /></label><label className="field"><span>Confirm new password</span><input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" minLength={8} required /></label><div><button type="submit" className="btn btn-primary" disabled={pwBusy}>{pwBusy && <span className="spinner spinner-sm" />}Change password</button></div></form></section>
        <section className="card"><div className="card-head"><div><h3>{theme === 'dark' ? <Moon size={17} /> : <Sun size={17} />}Appearance</h3><p className="muted small">Dark mode is the default. Your choice is saved on this device.</p></div><Badge tone="blue">{theme === 'dark' ? 'Dark' : 'Light'}</Badge></div><div className="theme-choice"><button type="button" className={`theme-option ${theme === 'dark' ? 'active' : ''}`} onClick={() => theme === 'light' && toggleTheme()}><span className="theme-swatch dark"><span /><span /></span><strong>Dark</strong><small>Default. Low-glare workspace.</small></button><button type="button" className={`theme-option ${theme === 'light' ? 'active' : ''}`} onClick={() => theme === 'dark' && toggleTheme()}><span className="theme-swatch light"><span /><span /></span><strong>Light</strong><small>Bright background for daytime use.</small></button></div></section>
        <section className="card"><div className="card-head"><div><h3><Shield size={17} />Session</h3><p className="muted small">Sessions last 30 days and are stored in an HttpOnly cookie.</p></div></div><p className="small muted">Log out on a shared computer when you finish. Your data stays saved in your account.</p><div style={{ marginTop: 12 }}><button type="button" className="btn btn-secondary" onClick={() => void logout()}>Log out</button></div></section>
      </div>}

      {tab === 'preferences' && <div className="settings-grid">
        <section className="card settings-span-2"><div className="card-head"><div><h3><Wallet size={17} />Your goals and constraints</h3><p className="muted small">Used by the Dashboard, Finder, recommendations and onboarding. These are your targets, not guarantees.</p></div><Badge tone={prefsDirty ? 'amber' : 'neutral'}>{prefsDirty ? 'Unsaved changes' : 'Saved'}</Badge></div>
          <div className="form-grid form-grid-3">
            <label className="field"><span>Minimum budget ($)</span><input type="number" min={0} step={50} value={prefs.budgetMin} onChange={(e) => setPrefs({ ...prefs, budgetMin: Number(e.target.value) })} /></label>
            <label className="field"><span>Maximum startup budget ($)</span><input type="number" min={0} step={50} value={prefs.budgetMax} onChange={(e) => setPrefs({ ...prefs, budgetMax: Number(e.target.value) })} /></label>
            <label className="field"><span>Maximum monthly overhead ($)</span><input type="number" min={0} step={25} value={prefs.overheadMax} onChange={(e) => setPrefs({ ...prefs, overheadMax: Number(e.target.value) })} /></label>
            <label className="field"><span>Monthly revenue target ($)</span><input type="number" min={0} step={500} value={prefs.revenueTarget} onChange={(e) => setPrefs({ ...prefs, revenueTarget: Number(e.target.value) })} /></label>
            <label className="field"><span>Monthly profit target ($)</span><input type="number" min={0} step={500} value={prefs.profitTarget} onChange={(e) => setPrefs({ ...prefs, profitTarget: Number(e.target.value) })} /></label>
            <label className="field"><span>Maximum owner hours per week</span><input type="number" min={0} max={168} step={1} value={prefs.hoursMax} onChange={(e) => setPrefs({ ...prefs, hoursMax: Number(e.target.value) })} /></label>
            <label className="field"><span>Automation preference</span><select value={prefs.automationPreference} onChange={(e) => setPrefs({ ...prefs, automationPreference: e.target.value })}>{['Low', 'Moderate', 'High', 'Very high'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Delegation preference</span><select value={prefs.delegationPreference} onChange={(e) => setPrefs({ ...prefs, delegationPreference: e.target.value })}>{['Low', 'Moderate', 'High', 'Very high'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Risk tolerance</span><select value={prefs.riskTolerance} onChange={(e) => setPrefs({ ...prefs, riskTolerance: e.target.value })}>{['Low', 'Moderate', 'High'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Skill level</span><select value={prefs.skills} onChange={(e) => setPrefs({ ...prefs, skills: e.target.value })}>{['No experience required', 'Beginner', 'Intermediate', 'Advanced'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Launch timeline</span><select value={prefs.launchTimeline} onChange={(e) => setPrefs({ ...prefs, launchTimeline: e.target.value })}>{['1 week', '2 weeks', '30 days', '60 days', '90 days', 'Flexible'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Recurring revenue priority</span><select value={prefs.recurringPriority} onChange={(e) => setPrefs({ ...prefs, recurringPriority: e.target.value })}>{['Low', 'Moderate', 'High'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Inventory preference</span><select value={prefs.inventoryPreference} onChange={(e) => setPrefs({ ...prefs, inventoryPreference: e.target.value })}>{['No inventory', 'Low inventory', 'Any'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Location preference</span><select value={prefs.locationPreference} onChange={(e) => setPrefs({ ...prefs, locationPreference: e.target.value })}>{['Remote only', 'Local only', 'Either'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Scalability priority</span><select value={prefs.scalabilityPriority} onChange={(e) => setPrefs({ ...prefs, scalabilityPriority: e.target.value })}>{['Low', 'Moderate', 'High'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Owner involvement goal</span><select value={prefs.ownerInvolvement} onChange={(e) => setPrefs({ ...prefs, ownerInvolvement: e.target.value })}>{['Under 10 hours per week after establishment', '10–20 hours per week', '20–35 hours per week', 'Flexible'].map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
          <div className="field" style={{ marginTop: 14 }}><span>Business types you are open to</span><div className="checkbox-grid">{BUSINESS_TYPES.map((t) => <label key={t} className="check-chip"><input type="checkbox" checked={selectedBusinessTypes.includes(t)} onChange={() => toggleType(t)} />{t}</label>)}</div></div>
          <label className="field" style={{ marginTop: 14 }}><span>Notes about your situation</span><textarea rows={3} value={prefs.notes} onChange={(e) => setPrefs({ ...prefs, notes: e.target.value })} placeholder="Skills, time available, capital, market access…" /></label>
          <div className="row-gap" style={{ marginTop: 14 }}><button type="button" className="btn btn-primary" onClick={() => void savePrefs()} disabled={savingPrefs || !prefsDirty}>{savingPrefs ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save preferences</button><button type="button" className="btn btn-secondary" onClick={() => setPrefs({ ...preferences })} disabled={!prefsDirty}>Discard changes</button></div>
        </section>
      </div>}

      {tab === 'weights' && <div className="settings-grid">
        <section className="card settings-span-2"><div className="card-head"><div><h3><SlidersHorizontal size={17} />What matters most to you?</h3><p className="muted small">Each opportunity has 11 sub-scores from 0–100. The final score is a weighted average: Σ(sub-score × weight) ÷ Σ(weights). Weights are relative, so 20 vs 10 counts twice as much. Changes apply on every page.</p></div><Badge tone="blue">Total weight: {weightSum}</Badge></div>
          <div className="weights-list">{WEIGHT_LABELS.map((w) => { const val = Math.max(0, Number(weights[w.key as WeightKey] ?? 0)); const share = weightSum > 0 ? (val / weightSum) * 100 : 0; return <div key={w.key} className="weight-row"><div className="weight-head"><div><strong>{w.label}</strong><span className="small muted">{w.hint}</span></div><div className="weight-value"><Badge tone="neutral">{share.toFixed(1)}% of score</Badge><input type="number" min={0} max={100} step={1} value={val} onChange={(e) => setLocalWeights({ ...weights, [w.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} aria-label={`${w.label} weight`} /></div></div><input type="range" min={0} max={100} step={1} value={val} onChange={(e) => setLocalWeights({ ...weights, [w.key]: Number(e.target.value) })} aria-label={`${w.label} slider`} /></div>; })}</div>
          {weightSum === 0 && <ErrorBanner message="All weights are zero. Set at least one weight above zero before saving." />}
          <div className="row-gap wrap" style={{ marginTop: 16 }}><button type="button" className="btn btn-primary" onClick={() => void saveWeightsNow()} disabled={savingWeights || weightSum === 0 || JSON.stringify(weights) === JSON.stringify(preferences.weights)}>{savingWeights ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save weights</button><button type="button" className="btn btn-secondary" onClick={() => void resetWeightsNow()}><RotateCcw size={15} />Reset to defaults</button><span className="small muted">Unsaved changes are not applied to scores until you press “Save weights”.</span></div>
        </section>
        <InfoNote tone="info"><strong>How scoring stays transparent:</strong> Profit, startup cost, overhead and launch speed sub-scores are formulas from the idea's numbers. Other sub-scores are labeled estimates. Change weights to reflect your goals. The score is a decision aid, not a prediction of profit.</InfoNote>
      </div>}

      {tab === 'ai' && <div className="settings-grid">
        <section className="card"><div className="card-head"><div><h3><BrainCircuit size={17} />AI configuration</h3><p className="muted small">AI runs only on the server. Your API key is never sent to the browser.</p></div><Badge tone={aiStatus?.configured ? 'emerald' : 'amber'}>{aiStatus?.configured ? 'AI configured' : 'AI not configured'}</Badge></div>
          {aiStatus?.configured ? <div className="detail-list"><div><span>Provider host</span><strong>{aiStatus.providerHost || 'Configured endpoint'}</strong></div><div><span>Model</span><strong>{aiStatus.model || '—'}</strong></div><div><span>Monthly AI requests</span><strong>{aiStatus.monthlyUsed} / {aiStatus.monthlyLimit}</strong></div><div><span>Live web research (Tavily)</span><strong>{aiStatus.researchConfigured ? 'Configured' : 'Not configured'}</strong></div></div> : <><p className="muted">Real AI features are turned off until a server-side key is added. No fake AI output is generated. The app still works with curated opportunity models, deterministic profiles, starter plans, finance and templates.</p><pre className="code-block">{`# .env in the project root
GEMINI_API_KEY=your_key_here
AI_MODEL=gemini-3.5-flash-lite
AI_MONTHLY_REQUEST_LIMIT=500

# Optional: live web research
TAVILY_API_KEY=your_tavily_key`}</pre><p className="small muted">Restart the server after editing <code>.env</code>. Requests use the native Google Gemini REST endpoint and the <code>x-goog-api-key</code> header.</p></>}
          <div className="row-gap" style={{ marginTop: 12 }}><button type="button" className="btn btn-secondary" onClick={() => void refreshAiStatus()}>Refresh AI status</button></div>
        </section>
        <section className="card"><div className="card-head"><div><h3><Database size={17} />Your data and privacy</h3><p className="muted small">Private per account. You can export or delete everything.</p></div></div>
          <div className="detail-list"><div><span>Account</span><strong>{user.email}</strong></div><div><span>Member since</span><strong>{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</strong></div></div>
          <h4 style={{ marginTop: 16 }}>Export my data</h4><p className="small muted">Download one JSON file with your profile, preferences, saved and generated ideas, plans, projects, tasks, expenses, revenue, milestones, scenarios, automations, leverage notes, documents, conversations, research and AI usage.</p><button type="button" className="btn btn-secondary" onClick={() => void exportData()} disabled={exporting}>{exporting ? <span className="spinner spinner-sm" /> : <Download size={15} />}Export all my data (JSON)</button>
          <div className="danger-zone"><h4><Trash2 size={15} />Delete account and all data</h4><p className="small muted">This permanently deletes your account, ideas, plans, projects, documents, conversations, research and preferences. It cannot be undone. Export your data first.</p><button type="button" className="btn btn-danger" onClick={() => { setDeletePassword(''); setDeleteConfirmText(''); setDeleteError(''); setDeleteOpen(true); }} disabled={user.email === 'demo@cashflow.ai'} title={user.email === 'demo@cashflow.ai' ? 'The shared demo account cannot be deleted.' : undefined}><Trash2 size={15} />Delete my account</button>{user.email === 'demo@cashflow.ai' && <p className="small muted">The shared demo account is protected from deletion. Create your own account to test full data controls.</p>}</div>
        </section>
        <InfoNote tone="warn"><strong>AI and research limits:</strong> AI answers and generated chapters can be wrong. Validate every number and claim. Live research returns search snippets, not audited data. Nothing in this app guarantees income or business results.</InfoNote>
      </div>}

      {deleteOpen && <ConfirmDialog title="Delete your account permanently?" message={<div className="form-stack"><p>This deletes <strong>{user.email}</strong> and all of its data. It cannot be undone.</p><label className="field"><span>Type DELETE to confirm</span><input value={deleteConfirmText} onChange={(e) => setDeleteConfirmText(e.target.value)} placeholder="DELETE" autoComplete="off" /></label><label className="field"><span>Your password</span><input type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} autoComplete="current-password" /></label>{deleteError && <ErrorBanner message={deleteError} />}</div>} confirmLabel="Delete account and all data" onConfirm={() => void deleteAccount()} onClose={() => setDeleteOpen(false)} busy={deleting} />}
    </div>
  );
}
