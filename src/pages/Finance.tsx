import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calculator, Download, RotateCcw, Save, Trash2, TrendingUp, Wallet } from 'lucide-react';
import { useApp } from '../state';
import type { FinanceInputs } from '../types';
import { DEFAULT_FINANCE_INPUTS, FINANCE_FIELD_META, SCENARIO_LABELS, applyScenario, formatMoney, formatNumber, formatPct, projectFinance, summarizeFinance, type ScenarioName } from '../lib/finance';
import { Badge, EmptyState, InfoNote, Modal, PageHeader } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { downloadMarkdown, type ExportDoc } from '../lib/export';

const tooltipStyle = { backgroundColor: 'rgba(9, 13, 18, 0.96)', border: '1px solid rgba(148,163,184,0.25)', borderRadius: 12, color: '#f1f5f9', fontSize: 12 };
const axisStyle = { fill: '#7c8a9b', fontSize: 11 };
const HORIZONS = [3, 6, 12, 24, 36];
const GROUPS = ['Startup & pricing', 'Customers', 'Costs', 'Rates', 'Owner & tax'];

export function Finance() {
  const { ideas, savedIds, toast, navigate, route } = useApp();
  const initialIdea = useMemo(() => {
    const q = route.query.get('idea');
    return ideas.find((i) => i.id === q) || ideas.find((i) => savedIds.includes(i.id)) || ideas[0];
  }, [ideas, savedIds, route.query]);
  const [ideaId, setIdeaId] = useState(initialIdea?.id ?? '');
  const idea = ideas.find((i) => i.id === ideaId) ?? initialIdea;
  const [inputs, setInputs] = useState<FinanceInputs>(idea?.financeDefaults ?? DEFAULT_FINANCE_INPUTS);
  const [scenario, setScenario] = useState<ScenarioName>('base');
  const [horizon, setHorizon] = useState(12);
  const [savedScenarios, setSavedScenarios] = useState<any[]>([]);
  const [saveOpen, setSaveOpen] = useState(false);
  const [scenarioName, setScenarioName] = useState('');
  const [saving, setSaving] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => { if (!idea && initialIdea) { setIdeaId(initialIdea.id); setInputs(initialIdea.financeDefaults); } }, [initialIdea]);
  useEffect(() => { api.get('/api/finance/scenarios').then((res) => setSavedScenarios(res.scenarios)).catch(() => undefined); }, []);

  function chooseIdea(id: string) {
    const next = ideas.find((i) => i.id === id);
    setIdeaId(id);
    if (next) { setInputs({ ...next.financeDefaults }); toast(`Loaded finance assumptions for “${next.name}”.`, 'info'); }
  }
  function reset() { if (idea) { setInputs({ ...idea.financeDefaults }); toast('Reset to the business defaults.', 'info'); } }

  const scenarioInputs = useMemo(() => applyScenario(inputs, scenario), [inputs, scenario]);
  const fullRows = useMemo(() => projectFinance(inputs, 36, scenario), [inputs, scenario]);
  const chartRows = useMemo(() => fullRows.slice(0, horizon).map((r) => ({ ...r, monthLabel: `M${r.month}`, revenue: Math.round(r.grossRevenue), expenses: Math.round(r.cogs + r.paymentFees + r.operatingExpenses + r.ownerCompensation), profit: Math.round(r.operatingProfit), afterTax: Math.round(r.afterTaxCashFlow), cumulative: Math.round(r.cumulativeCashFlow), customers: Math.round(r.activeSubscribers) })), [fullRows, horizon]);
  const summary = useMemo(() => summarizeFinance(inputs, fullRows, scenario), [inputs, fullRows, scenario]);
  const scenarios = useMemo(() => (['conservative', 'base', 'optimistic'] as ScenarioName[]).map((s) => { const rows = projectFinance(inputs, 36, s); return { key: s, label: SCENARIO_LABELS[s], summary: summarizeFinance(inputs, rows, s) }; }), [inputs]);
  const breakEvenMonth = chartRows.find((r) => r.cumulative >= 0)?.month ?? null;

  function setField(key: keyof FinanceInputs, value: string) {
    const n = value === '' ? 0 : Number(value);
    setInputs((prev) => ({ ...prev, [key]: Number.isFinite(n) ? n : 0 }));
  }
  async function saveScenario() {
    if (!scenarioName.trim()) return;
    setSaving(true);
    try {
      const res = await api.post('/api/finance/scenarios', { ideaId: idea?.id, name: scenarioName.trim(), inputs });
      setSavedScenarios((prev) => [res.scenario, ...prev]); setSaveOpen(false); setScenarioName(''); toast('Financial scenario saved.');
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setSaving(false); }
  }
  async function deleteScenario(id: string) {
    try { await api.del(`/api/finance/scenarios/${id}`); setSavedScenarios((prev) => prev.filter((s) => s.id !== id)); toast('Scenario deleted.'); } catch (err) { toast(errorMessage(err), 'error'); }
  }
  function loadScenario(s: any) { setInputs({ ...DEFAULT_FINANCE_INPUTS, ...s.inputs }); if (s.ideaId) setIdeaId(s.ideaId); toast(`Loaded “${s.name}”.`, 'info'); }

  function exportDoc(): ExportDoc {
    return {
      title: `${idea?.name ?? 'Business'} — Financial Projections`, subtitle: `${SCENARIO_LABELS[scenario]} scenario · ${horizon} months · editable assumptions`,
      meta: [{ label: 'Business', value: idea?.name ?? 'Custom model' }, { label: 'Scenario', value: SCENARIO_LABELS[scenario] }, { label: 'Horizon', value: `${horizon} months` }, { label: 'Monthly revenue (month 1)', value: formatMoney(summary.monthlyGrossRevenue) }, { label: 'Monthly operating profit (month 1)', value: formatMoney(summary.monthlyOperatingProfit) }, { label: 'Break-even revenue', value: summary.breakEvenRevenue !== null ? formatMoney(summary.breakEvenRevenue) : 'Not reached' }],
      sections: [
        { heading: 'Assumptions (scenario-adjusted)', content: FINANCE_FIELD_META.map((f) => `- **${f.label}:** ${f.suffix === '%' ? formatPct(scenarioInputs[f.key]) : formatMoney(scenarioInputs[f.key])}`).join('\n') },
        { heading: 'Outputs', content: [`- Monthly gross revenue: ${formatMoney(summary.monthlyGrossRevenue)}`, `- Monthly gross profit: ${formatMoney(summary.monthlyGrossProfit)}`, `- Monthly operating expenses (before owner pay): ${formatMoney(summary.monthlyOperatingExpenses)}`, `- Monthly operating profit: ${formatMoney(summary.monthlyOperatingProfit)}`, `- Estimated after-tax cash flow: ${formatMoney(summary.afterTaxCashFlow)}`, `- Profit margin: ${formatPct(summary.profitMargin, 1)}`, `- Annual revenue (12 months): ${formatMoney(summary.annualRevenue)}`, `- Annual operating profit: ${formatMoney(summary.annualOperatingProfit)}`, `- Break-even revenue: ${summary.breakEvenRevenue !== null ? formatMoney(summary.breakEvenRevenue) : 'Not reached'}`, `- Break-even paying customers (blended): ${summary.breakEvenCustomers !== null ? formatNumber(Math.ceil(summary.breakEvenCustomers)) : '—'}`, `- Investment recovery: ${summary.recoveryPeriodMonths ? `Month ${summary.recoveryPeriodMonths}` : 'Not within 36 months'}`, `- Customer lifetime value: ${formatMoney(summary.ltv)}`, `- CAC: ${formatMoney(summary.cac)}`, `- LTV:CAC: ${summary.ltvCacRatio ? `${summary.ltvCacRatio.toFixed(1)}x` : '—'}`, `- Owner compensation: ${formatMoney(summary.ownerCompensation)}/mo`, `- Tax reserve: ${formatPct(scenarioInputs.taxReservePct)} of positive pre-tax profit`].join('\n') },
      ],
      tables: [{ title: `${horizon}-month projection`, headers: ['Month', 'Revenue', 'Expenses', 'Operating profit', 'After-tax cash flow', 'Cumulative cash flow', 'Subscribers'], rows: chartRows.map((r) => [r.month, formatMoney(r.revenue), formatMoney(r.expenses), formatMoney(r.profit), formatMoney(r.afterTax), formatMoney(r.cumulative), r.customers]) }],
      limitations: ['This is a scenario model, not a forecast or a guarantee.', 'Revenue and costs are assumptions you can edit. Validate prices, demand and vendor costs before relying on the output.', 'Taxes are a reserve percentage only and not tax advice. Debt payments, depreciation and capital expenditure are not modeled separately.', 'Owner compensation is shown separately from operating expenses. Payment fees and delivery costs are not double-counted in overhead.'],
    };
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Financial Projections" title="Model the money before you spend it" subtitle="Edit every assumption and see revenue, gross profit, operating profit and cash flow recalculate instantly. Revenue, profit and cash flow stay separate." actions={<><button type="button" className="btn btn-secondary" onClick={() => setSaveOpen(true)}><Save size={15} />Save scenario</button><button type="button" className="btn btn-secondary" onClick={() => downloadMarkdown(exportDoc())}><Download size={15} />Export Markdown</button></>} />

      <section className="card finance-toolbar">
        <div className="finance-toolbar-row">
          <label className="field"><span>Business model</span><select value={ideaId} onChange={(e) => chooseIdea(e.target.value)}>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          <div className="field"><span>Scenario</span><div className="segmented">{scenarios.map((s) => <button type="button" key={s.key} className={scenario === s.key ? 'active' : ''} onClick={() => setScenario(s.key)}>{s.label}</button>)}</div></div>
          <div className="field"><span>Projection horizon</span><div className="segmented">{HORIZONS.map((h) => <button type="button" key={h} className={horizon === h ? 'active' : ''} onClick={() => setHorizon(h)}>{h} mo</button>)}</div></div>
          <div className="field"><span>Actions</span><div className="row-gap"><button type="button" className="btn btn-ghost btn-sm" onClick={reset}><RotateCcw size={14} />Reset</button>{idea && <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`/idea/${idea.id}`)}>Open profile</button>}</div></div>
        </div>
        <div className="scenario-summary">{scenarios.map((s) => <button type="button" key={s.key} className={`scenario-card ${scenario === s.key ? 'selected' : ''}`} onClick={() => setScenario(s.key)}><span>{s.label}</span><strong>{formatMoney(s.summary.monthlyOperatingProfit)}</strong><small>month-1 operating profit · {formatMoney(s.summary.monthlyGrossRevenue)} revenue</small></button>)}</div>
      </section>

      <div className="finance-grid">
        <section className="card finance-inputs">
          <div className="card-head"><div><h3><Calculator size={17} />Assumptions</h3><p className="muted small">Monthly unless labeled. Change a field to recalculate instantly.</p></div><Badge tone="blue">Editable</Badge></div>
          {GROUPS.map((group) => {
            if (group === 'Owner & tax' && !showAdvanced) return null;
            const fields = FINANCE_FIELD_META.filter((f) => f.group === group);
            return <div key={group} className="input-group"><h4>{group}</h4><div className="form-grid form-grid-2">{fields.map((f) => <label key={f.key} className="field" title={f.hint}><span>{f.label}{f.suffix ? ` (${f.suffix})` : ''}</span><input type="number" min={0} step={f.step ?? (f.suffix === '%' ? 0.1 : 10)} value={Number.isFinite(inputs[f.key]) ? inputs[f.key] : 0} onChange={(e) => setField(f.key, e.target.value)} />{f.hint && <small className="muted field-hint">{f.hint}</small>}</label>)}</div></div>;
          })}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAdvanced((s) => !s)}>{showAdvanced ? 'Hide owner & tax fields' : 'Show owner compensation & tax reserve'}</button>
          <InfoNote tone="info"><strong>No double counting:</strong> delivery costs and payment fees are separate from operating expenses. Owner compensation comes after operating profit. Tax reserve applies only to positive pre-tax profit. Startup investment appears once in cumulative cash flow.</InfoNote>
        </section>

        <section className="finance-output">
          <div className="output-grid">
            <OutputCard label="Monthly gross revenue" value={formatMoney(summary.monthlyGrossRevenue)} sub={`Month 1, ${SCENARIO_LABELS[scenario].toLowerCase()} scenario`} tone="blue" />
            <OutputCard label="Monthly gross profit" value={formatMoney(summary.monthlyGrossProfit)} sub="After delivery costs, refunds and fees" />
            <OutputCard label="Monthly operating expenses" value={formatMoney(summary.monthlyOperatingExpenses)} sub="Fixed overhead before owner pay" tone="amber" />
            <OutputCard label="Monthly operating profit" value={formatMoney(summary.monthlyOperatingProfit)} sub="Before owner pay and tax" tone={summary.monthlyOperatingProfit >= 0 ? 'emerald' : 'red'} />
            <OutputCard label="Estimated after-tax cash flow" value={formatMoney(summary.afterTaxCashFlow)} sub="Month 1, after owner pay and tax reserve" tone={summary.afterTaxCashFlow >= 0 ? 'emerald' : 'red'} />
            <OutputCard label="Estimated profit margin" value={formatPct(summary.profitMargin, 1)} sub="Operating profit ÷ gross revenue" />
            <OutputCard label="Annual revenue" value={formatMoney(summary.annualRevenue)} sub="First 12 months of this scenario" tone="blue" />
            <OutputCard label="Annual operating profit" value={formatMoney(summary.annualOperatingProfit)} sub="Before owner pay and tax" tone={summary.annualOperatingProfit >= 0 ? 'emerald' : 'red'} />
            <OutputCard label="Break-even revenue" value={summary.breakEvenRevenue !== null ? formatMoney(summary.breakEvenRevenue) : 'Not reached'} sub="Covers variable costs, overhead and owner pay" tone={summary.breakEvenRevenue !== null ? 'emerald' : 'red'} />
            <OutputCard label="Break-even customers" value={summary.breakEvenCustomers !== null ? formatNumber(Math.ceil(summary.breakEvenCustomers)) : '—'} sub="Blended paying customers at month-1 economics" tone="amber" />
            <OutputCard label="Investment recovery" value={summary.recoveryPeriodMonths ? `Month ${summary.recoveryPeriodMonths}` : 'Not within 36 mo'} sub="Cumulative cash flow turns positive" tone={summary.recoveryPeriodMonths ? 'emerald' : 'red'} />
            <OutputCard label="LTV : CAC" value={summary.ltvCacRatio !== null ? `${summary.ltvCacRatio.toFixed(1)}x` : '—'} sub={`LTV ${formatMoney(summary.ltv)} · CAC ${formatMoney(summary.cac)}`} tone={summary.ltvCacRatio !== null && summary.ltvCacRatio >= 3 ? 'emerald' : 'amber'} />
          </div>
          <div className="output-secondary"><div><span>Owner compensation</span><strong>{formatMoney(summary.ownerCompensation)}/mo</strong></div><div><span>Tax reserve rate</span><strong>{formatPct(scenarioInputs.taxReservePct)}</strong></div><div><span>Break-even reachable</span><strong>{summary.breakEvenPossible ? 'Yes, with current assumptions' : 'No — raise price or cut costs'}</strong></div><div><span>Chart break-even</span><strong>{breakEvenMonth ? `Month ${breakEvenMonth} cumulative cash flow` : 'Not in selected horizon'}</strong></div></div>

          <section className="card chart-card"><div className="card-head"><div><h3>Revenue vs expenses vs profit</h3><p className="muted small">{horizon}-month {SCENARIO_LABELS[scenario].toLowerCase()} scenario.</p></div></div>
            <ResponsiveContainer width="100%" height={280}><LineChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} /><XAxis dataKey="monthLabel" tick={axisStyle} axisLine={false} tickLine={false} /><YAxis tick={axisStyle} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} formatter={(v: any) => formatMoney(Number(v))} /><Legend wrapperStyle={{ fontSize: 12 }} /><Line type="monotone" dataKey="revenue" name="Revenue" stroke="#3b82f6" strokeWidth={2.5} dot={false} /><Line type="monotone" dataKey="expenses" name="Expenses" stroke="#f59e0b" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="profit" name="Operating profit" stroke="#10b981" strokeWidth={2.5} dot={false} /><ReferenceLine y={0} stroke="rgba(148,163,184,0.4)" /></LineChart></ResponsiveContainer>
          </section>
          <div className="chart-grid chart-grid-2">
            <section className="card chart-card"><div className="card-head"><div><h3>Cumulative cash flow</h3><p className="muted small">Includes startup investment in month 1.</p></div></div><ResponsiveContainer width="100%" height={220}><AreaChart data={chartRows}><defs><linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#10b981" stopOpacity={0.35} /><stop offset="95%" stopColor="#10b981" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} /><XAxis dataKey="monthLabel" tick={axisStyle} axisLine={false} tickLine={false} /><YAxis tick={axisStyle} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} formatter={(v: any) => formatMoney(Number(v))} /><ReferenceLine y={0} stroke="rgba(148,163,184,0.4)" /><Area type="monotone" dataKey="cumulative" name="Cumulative cash flow" stroke="#10b981" strokeWidth={2} fill="url(#cashGrad)" /></AreaChart></ResponsiveContainer></section>
            <section className="card chart-card"><div className="card-head"><div><h3>Customer growth</h3><p className="muted small">Active subscribers after churn and new customers.</p></div></div><ResponsiveContainer width="100%" height={220}><BarChart data={chartRows}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} /><XAxis dataKey="monthLabel" tick={axisStyle} axisLine={false} tickLine={false} /><YAxis tick={axisStyle} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="customers" name="Active subscribers" fill="#3b82f6" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></section>
          </div>
          <div className="chart-grid chart-grid-2">
            <section className="card chart-card"><div className="card-head"><div><h3>Monthly profit & after-tax cash flow</h3><p className="muted small">Operating profit is before owner pay. Cash flow includes owner pay and tax reserve.</p></div></div><ResponsiveContainer width="100%" height={220}><BarChart data={chartRows}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} /><XAxis dataKey="monthLabel" tick={axisStyle} axisLine={false} tickLine={false} /><YAxis tick={axisStyle} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} formatter={(v: any) => formatMoney(Number(v))} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="profit" name="Operating profit" fill="#10b981" radius={[4, 4, 0, 0]} /><Bar dataKey="afterTax" name="After-tax cash flow" fill="#8b5cf6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></section>
            <section className="card chart-card"><div className="card-head"><div><h3>Break-even point</h3><p className="muted small">Revenue needed to cover delivery costs, payment fees, overhead and owner pay at month-1 economics.</p></div></div>{summary.breakEvenRevenue !== null ? <div className="breakeven-panel"><div className="breakeven-bar"><div className="breakeven-fill" style={{ width: `${Math.min(100, (summary.monthlyGrossRevenue / Math.max(1, summary.breakEvenRevenue)) * 100)}%` }} /></div><div className="breakeven-labels"><span>Month-1 revenue {formatMoney(summary.monthlyGrossRevenue)}</span><span>Break-even {formatMoney(summary.breakEvenRevenue)}</span></div><p className="small muted">At current assumptions you need about <strong>{summary.breakEvenCustomers !== null ? Math.ceil(summary.breakEvenCustomers) : '—'}</strong> blended paying customers to reach break-even. If the bar is shorter than 100%, the model is not profitable yet.</p><p className="small muted">Formula: (fixed operating expenses + owner compensation) ÷ contribution margin ratio. The ratio subtracts refunds, payment fees and variable delivery costs from revenue.</p></div> : <InfoNote tone="warn">Break-even is not reachable with these price and cost assumptions. Raise the price, reduce delivery costs or cut fixed expenses.</InfoNote>}</section>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-head"><div><h3><Wallet size={17} />Saved financial scenarios</h3><p className="muted small">Saved with the current inputs. Loading a scenario does not change your project data.</p></div><Badge tone="neutral">{savedScenarios.length} saved</Badge></div>
        {savedScenarios.length === 0 ? <EmptyState icon={<TrendingUp size={22} />} title="No saved scenarios yet" text="Adjust assumptions, then choose “Save scenario” to keep a version you can return to." action={<button type="button" className="btn btn-secondary" onClick={() => setSaveOpen(true)}><Save size={15} />Save this scenario</button>} /> : <div className="scenario-list">{savedScenarios.map((s) => <div key={s.id} className="scenario-list-row"><div><strong>{s.name}</strong><span className="small muted">{s.ideaId ? ideas.find((i) => i.id === s.ideaId)?.name ?? 'Business removed' : 'Custom model'} · saved {new Date(s.createdAt).toLocaleDateString()}</span></div><div className="row-gap"><button type="button" className="btn btn-secondary btn-sm" onClick={() => loadScenario(s)}>Load</button><button type="button" className="icon-btn icon-btn-sm" title="Delete scenario" onClick={() => void deleteScenario(s.id)}><Trash2 size={14} /></button></div></div>)}</div>}
      </section>

      <InfoNote tone="warn"><strong>Limitations:</strong> These are editable scenario projections, not forecasts. They exclude debt payments, depreciation and capital expenditure. The tax reserve is a planning percentage, not tax advice. Update assumptions as real customer, vendor and delivery data arrives.</InfoNote>

      {saveOpen && <Modal title="Save financial scenario" onClose={() => setSaveOpen(false)} footer={<><button type="button" className="btn btn-secondary" onClick={() => setSaveOpen(false)}>Cancel</button><button type="button" className="btn btn-primary" onClick={() => void saveScenario()} disabled={saving || !scenarioName.trim()}>{saving && <span className="spinner spinner-sm" />}Save scenario</button></>}><label className="field"><span>Scenario name</span><input value={scenarioName} onChange={(e) => setScenarioName(e.target.value)} placeholder="Example: $499 plan, 5 new customers/mo, lean tools" autoFocus maxLength={100} /></label><p className="small muted">Saves the current assumptions for {idea?.name ?? 'your model'}.</p></Modal>}
    </div>
  );
}

function OutputCard({ label, value, sub, tone = 'emerald' }: { label: string; value: string; sub: string; tone?: 'emerald' | 'blue' | 'amber' | 'red' }) {
  return <div className={`output-card tone-${tone}`}><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>;
}
