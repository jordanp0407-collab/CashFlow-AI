import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Rocket, Sparkles } from 'lucide-react';
import { useApp, type AppPreferences } from '../state';
import { BUSINESS_TYPE_OPTIONS } from '../lib/filters';
import { formatMoney } from '../lib/finance';

const BUSINESS_TYPES = BUSINESS_TYPE_OPTIONS.filter((t) => t !== 'All business types' && t !== 'Brick and mortar' && t !== 'E-commerce');
const TYPES = ['Online', 'Service-based', 'Digital products', 'SaaS', 'Subscription business', 'AI-Powered', 'Agency', 'Local', 'Digital products', 'Marketplace', 'Lead generation'];

export function Onboarding() {
  const { preferences, completeOnboarding, toast, user } = useApp();
  const [step, setStep] = useState(1);
  const [p, setP] = useState<Partial<AppPreferences>>({
    budgetMax: preferences.budgetMax ?? 1000, budgetMin: 0, overheadMax: preferences.overheadMax ?? 250, revenueTarget: preferences.revenueTarget ?? 10000, profitTarget: preferences.profitTarget ?? 5000, hoursMax: preferences.hoursMax ?? 10,
    businessTypes: preferences.businessTypes ?? ['Online', 'Service-based', 'Digital products', 'SaaS', 'Subscription business', 'AI-Powered'],
    automationPreference: 'High', delegationPreference: 'High', riskTolerance: 'Moderate', scalabilityPriority: 'High', recurringPriority: 'High',
    skills: 'Beginner', launchTimeline: '2 weeks', inventoryPreference: 'No inventory', locationPreference: 'Remote only', notes: '',
  });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<AppPreferences>) => setP((prev) => ({ ...prev, ...patch }));
  const toggleType = (t: string) => set({ businessTypes: p.businessTypes?.includes(t) ? p.businessTypes.filter((x) => x !== t) : [...(p.businessTypes ?? []), t] });

  async function finish(skip = false) {
    setBusy(true);
    try {
      await completeOnboarding(skip ? {} : p);
      toast(skip ? 'Default discovery profile saved. You can change it in Settings.' : 'Your discovery profile is ready. Recommendations are now personalized.');
    } finally { setBusy(false); }
  }

  return (
    <div className="onboarding-backdrop">
      <div className="onboarding-card">
        <div className="onboarding-head">
          <div><div className="eyebrow"><Sparkles size={13} /> Welcome, {user.name.split(' ')[0]}</div><h1>Build your discovery profile</h1><p className="muted">Tell us what you want from a business. We use this to rank opportunities and personalize recommendations. No answers are shared.</p></div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void finish(true)} disabled={busy}>Skip for now</button>
        </div>
        <div className="onboarding-steps">
          {[1, 2, 3].map((n) => <div key={n} className={`onboarding-step ${step === n ? 'active' : step > n ? 'done' : ''}`}><span>{step > n ? <Check size={14} /> : n}</span><div><strong>{n === 1 ? 'Money & time' : n === 2 ? 'Business model fit' : 'Skills & launch'}</strong><small>{n === 1 ? 'Budget, overhead and targets' : n === 2 ? 'Types, automation and risk' : n === 3 ? 'Experience and timeline' : ''}</small></div></div>)}
        </div>
        <div className="onboarding-body">
          {step === 1 && <>
            <div className="form-grid form-grid-2">
              <label className="field"><span>Startup budget (USD)</span><input type="number" min={0} step={100} value={p.budgetMax} onChange={(e) => set({ budgetMax: Math.max(0, Number(e.target.value)) })} /><small className="muted">Default: under $1,000</small></label>
              <label className="field"><span>Preferred monthly overhead (USD)</span><input type="number" min={0} step={25} value={p.overheadMax} onChange={(e) => set({ overheadMax: Math.max(0, Number(e.target.value)) })} /><small className="muted">Default: under $250</small></label>
              <label className="field"><span>Desired monthly revenue (USD)</span><input type="number" min={0} step={500} value={p.revenueTarget} onChange={(e) => set({ revenueTarget: Math.max(0, Number(e.target.value)) })} /><small className="muted">Planning target, not a guarantee</small></label>
              <label className="field"><span>Desired monthly profit (USD)</span><input type="number" min={0} step={500} value={p.profitTarget} onChange={(e) => set({ profitTarget: Math.max(0, Number(e.target.value)) })} /><small className="muted">Default target: $5,000–$25,000+</small></label>
              <label className="field"><span>Available hours per week</span><input type="number" min={1} max={80} step={1} value={p.hoursMax} onChange={(e) => set({ hoursMax: Math.max(1, Number(e.target.value)) })} /><small className="muted">Default: under 10 hours after establishment</small></label>
              <label className="field"><span>Monthly revenue goal summary</span><div className="static-value">{formatMoney(p.budgetMax ?? 0)} startup · {formatMoney(p.overheadMax ?? 0)}/mo overhead · {formatMoney(p.profitTarget ?? 0)}/mo profit target</div></label>
            </div>
          </>}
          {step === 2 && <>
            <div className="field"><span>Preferred business types</span><div className="chip-grid">{BUSINESS_TYPES.map((t) => <button type="button" key={t} className={`chip ${p.businessTypes?.includes(t) ? 'selected' : ''}`} onClick={() => toggleType(t)}>{t}</button>)}</div></div>
            <div className="form-grid form-grid-2">
              <label className="field"><span>Automation priority</span><select value={p.automationPreference} onChange={(e) => set({ automationPreference: e.target.value })}><option>High</option><option>Moderate</option><option>Low</option></select></label>
              <label className="field"><span>Delegation / human leverage priority</span><select value={p.delegationPreference} onChange={(e) => set({ delegationPreference: e.target.value })}><option>High</option><option>Moderate</option><option>Low</option></select></label>
              <label className="field"><span>Recurring revenue priority</span><select value={p.recurringPriority} onChange={(e) => set({ recurringPriority: e.target.value })}><option>High</option><option>Moderate</option><option>Low</option></select></label>
              <label className="field"><span>Scalability priority</span><select value={p.scalabilityPriority} onChange={(e) => set({ scalabilityPriority: e.target.value })}><option>High</option><option>Moderate</option><option>Low</option></select></label>
              <label className="field"><span>Risk tolerance</span><select value={p.riskTolerance} onChange={(e) => set({ riskTolerance: e.target.value })}><option>Low</option><option>Moderate</option><option>High</option></select></label>
              <label className="field"><span>Inventory preference</span><select value={p.inventoryPreference} onChange={(e) => set({ inventoryPreference: e.target.value })}><option>No inventory</option><option>Low inventory</option><option>Inventory is fine</option></select></label>
            </div>
          </>}
          {step === 3 && <>
            <div className="form-grid form-grid-2">
              <label className="field"><span>Your current skill level</span><select value={p.skills} onChange={(e) => set({ skills: e.target.value })}><option>No experience required</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
              <label className="field"><span>Preferred launch timeline</span><select value={p.launchTimeline} onChange={(e) => set({ launchTimeline: e.target.value })}><option>Same day</option><option>1–3 days</option><option>1 week</option><option>2 weeks</option><option>30 days</option><option>60 days</option><option>90 days</option></select></label>
              <label className="field"><span>Physical location preference</span><select value={p.locationPreference} onChange={(e) => set({ locationPreference: e.target.value })}><option>Remote only</option><option>Local is fine</option><option>No preference</option></select></label>
              <label className="field"><span>Owner involvement goal</span><select value={p.ownerInvolvement} onChange={(e) => set({ ownerInvolvement: e.target.value })}><option>Under 10 hours per week after establishment</option><option>10–20 hours per week</option><option>Full-time involvement is fine</option></select></label>
            </div>
            <label className="field"><span>Anything else we should know? (optional)</span><textarea rows={3} value={p.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Example: I have experience in dental sales and want a B2B service I can run from home." /></label>
            <div className="info-note info-note-info"><Sparkles size={16} /><div>You can change every preference later in Settings. This profile powers the personalized recommendations on your dashboard.</div></div>
          </>}
        </div>
        <div className="onboarding-foot">
          <button type="button" className="btn btn-secondary" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1 || busy}><ArrowLeft size={15} />Back</button>
          <span className="small muted">Step {step} of 3 · optional questions</span>
          {step < 3 ? <button type="button" className="btn btn-primary" onClick={() => setStep((s) => s + 1)}>Continue<ArrowRight size={15} /></button> : <button type="button" className="btn btn-primary" onClick={() => void finish()} disabled={busy}>{busy ? <span className="spinner spinner-sm" /> : <Rocket size={15} />}Save & see my matches</button>}
        </div>
      </div>
    </div>
  );
}
