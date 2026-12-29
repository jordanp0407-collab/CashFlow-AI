import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Bot, BrainCircuit, Building2, CalendarClock, CircleDollarSign, FileText, Flame, Gauge, Landmark, Layers, Lightbulb, PiggyBank, Plus, Rocket, Search, Sparkles, Target, TrendingUp, Wallet, X } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from 'recharts';
import { useApp } from '../state';
import type { Idea } from '../types';
import { scoreIdea, scoreLabel, sortIdeas } from '../lib/scoring';
import { formatMoney, formatPct } from '../lib/finance';
import { buildRecommendations } from '../lib/recommendations';
import { api, errorMessage } from '../lib/api';
import { Badge, EmptyState, PageHeader, ScoreRing, SourceBadge } from '../components/ui';
import { MiniIdeaRow, OpportunityCard } from '../components/OpportunityCard';

const CHART_COLORS = ['#10b981', '#34d399', '#3b82f6', '#60a5fa', '#8b5cf6', '#f59e0b', '#14b8a6', '#a78bfa', '#22c55e', '#38bdf8'];
const tooltipStyle = { backgroundColor: 'rgba(9, 13, 18, 0.96)', border: '1px solid rgba(148,163,184,0.25)', borderRadius: 12, color: '#f1f5f9', fontSize: 12 };
const axisStyle = { fill: '#7c8a9b', fontSize: 11 };

export function Dashboard() {
  const { ideas, savedIds, preferences, user, navigate, toast, aiStatus } = useApp();
  const [projects, setProjects] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [dismissed, setDismissed] = useState<{ ideaId: string; recKey: string }[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadSide() {
    try {
      const [p, pl, d] = await Promise.all([api.get('/api/projects'), api.get('/api/plans'), api.get('/api/recommendations/dismissed')]);
      setProjects(p.projects); setPlans(pl.plans); setDismissed(d.dismissed);
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setLoading(false); }
  }
  useEffect(() => { void loadSide(); }, []);

  const metrics = useMemo(() => {
    const scored = ideas.map((i) => ({ idea: i, score: scoreIdea(i, preferences.weights) }));
    const byScore = [...scored].sort((a, b) => b.score - a.score);
    const highest = byScore[0];
    const lowestStartup = [...ideas].sort((a, b) => a.startupCost - b.startupCost)[0];
    const highestProfit = [...ideas].sort((a, b) => b.profitHigh - a.profitHigh)[0];
    const mostAutomated = [...ideas].sort((a, b) => b.automation - a.automation || b.subScores.leverage - a.subScores.leverage)[0];
    const avgMargin = ideas.length ? ideas.reduce((s, i) => s + i.margin, 0) / ideas.length : 0;
    const activeProjects = projects.filter((p) => p.status !== 'Completed');
    return { scored, byScore, highest, lowestStartup, highestProfit, mostAutomated, avgMargin, activeProjects, top10: byScore.slice(0, 10) };
  }, [ideas, preferences.weights, projects]);

  const recommendations = useMemo(() => buildRecommendations(ideas, preferences, dismissed, preferences.weights), [ideas, preferences, dismissed]);
  const recentlyGenerated = useMemo(() => ideas.filter((i) => i.source === 'ai').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3), [ideas]);
  const savedIdeas = useMemo(() => ideas.filter((i) => savedIds.includes(i.id)).sort((a, b) => scoreIdea(b, preferences.weights) - scoreIdea(a, preferences.weights)), [ideas, savedIds, preferences.weights]);
  const topProfit = useMemo(() => [...ideas].sort((a, b) => b.profitHigh - a.profitHigh).slice(0, 8).map((i) => ({ id: i.id, name: short(i.name), low: i.profitLow, high: i.profitHigh })), [ideas]);
  const costData = useMemo(() => metrics.byScore.slice(0, 8).map(({ idea }) => ({ id: idea.id, name: short(idea.name), cost: idea.startupCost, overhead: idea.monthlyOverhead })), [metrics.byScore]);
  const scoreData = useMemo(() => metrics.top10.map(({ idea, score }) => ({ id: idea.id, name: short(idea.name), score })), [metrics.top10]);
  const automationTop = useMemo(() => [...ideas].sort((a, b) => b.automation - a.automation).slice(0, 6), [ideas]);
  const recurringTop = useMemo(() => [...ideas].sort((a, b) => b.subScores.recurring - a.subScores.recurring).slice(0, 6), [ideas]);

  async function dismissRec(ideaId: string, recKey: string) {
    try {
      await api.post('/api/recommendations/dismiss', { ideaId, recKey });
      setDismissed((prev) => [...prev, { ideaId, recKey }]);
      toast('Recommendation dismissed. Future matches will avoid it for this category.');
    } catch (err) { toast(errorMessage(err), 'error'); }
  }
  async function restoreDismissed() {
    try { await api.del('/api/recommendations/dismissed'); setDismissed([]); toast('Dismissed recommendations restored.'); } catch (err) { toast(errorMessage(err), 'error'); }
  }

  const cards = [
    { label: 'Total Business Ideas', value: ideas.length, icon: <Lightbulb size={18} />, hint: `${ideas.filter((i) => i.source === 'seed').length} curated + ${ideas.filter((i) => i.source !== 'seed').length} yours`, tone: 'blue', onClick: () => navigate('/finder') },
    { label: 'Saved Business Ideas', value: savedIds.length, icon: <Target size={18} />, hint: 'Bookmarked in your workspace', tone: 'emerald', onClick: () => navigate('/saved') },
    { label: 'Active Business Projects', value: metrics.activeProjects.length, icon: <Rocket size={18} />, hint: `${projects.length} total projects`, tone: 'emerald', onClick: () => navigate('/projects') },
    { label: 'Highest Scoring Opportunity', value: metrics.highest ? `${metrics.highest.score}/100` : '—', icon: <Flame size={18} />, hint: metrics.highest?.idea.name ?? 'No ideas yet', tone: 'emerald', onClick: () => metrics.highest && navigate(`/idea/${metrics.highest.idea.id}`) },
    { label: 'Average Estimated Profit Margin', value: ideas.length ? formatPct(metrics.avgMargin, 1) : '—', icon: <PiggyBank size={18} />, hint: 'Average of modeled midpoints', tone: 'emerald' },
    { label: 'Lowest Startup Cost', value: metrics.lowestStartup ? formatMoney(metrics.lowestStartup.startupCost) : '—', icon: <Wallet size={18} />, hint: metrics.lowestStartup?.name ?? '', tone: 'blue', onClick: () => metrics.lowestStartup && navigate(`/idea/${metrics.lowestStartup.id}`) },
    { label: 'Highest Estimated Monthly Profit', value: metrics.highestProfit ? formatMoney(metrics.highestProfit.profitHigh) : '—', icon: <TrendingUp size={18} />, hint: `${metrics.highestProfit?.name ?? ''} (high end)`, tone: 'emerald', onClick: () => metrics.highestProfit && navigate(`/idea/${metrics.highestProfit.id}`) },
    { label: 'Most Automated Opportunity', value: metrics.mostAutomated ? `${metrics.mostAutomated.automation}/100` : '—', icon: <BrainCircuit size={18} />, hint: metrics.mostAutomated?.name ?? '', tone: 'blue', onClick: () => metrics.mostAutomated && navigate(`/idea/${metrics.mostAutomated.id}`) },
    { label: 'Active Business Plans', value: plans.length, icon: <FileText size={18} />, hint: 'Saved plans in your workspace', tone: 'violet', onClick: () => navigate('/plans') },
  ];

  return (
    <div className="page">
      <div className="hero-panel">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={13} /> CashFlow AI · Business Opportunity Engine</div>
          <h1>Welcome to CashFlow AI</h1>
          <p>Discover high-potential business opportunities, build automated income systems, and turn ideas into executable business plans.</p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/generator')}><Plus size={16} />Generate Business Ideas</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/top')}><Flame size={16} />Find Top Opportunities</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/plans')}><FileText size={16} />Create Business Plan</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/assistant')}><Bot size={16} />Ask AI Assistant</button>
          </div>
        </div>
        <div className="hero-side">
          <div className="hero-profile">
            <span className="small muted">Your discovery profile</span>
            <div><strong>{formatMoney(preferences.budgetMax)}</strong> startup</div>
            <div><strong>{formatMoney(preferences.overheadMax)}/mo</strong> overhead</div>
            <div><strong>{formatMoney(preferences.profitTarget)}/mo</strong> profit target</div>
            <div><strong>{preferences.hoursMax} hrs/week</strong> owner time goal</div>
            <button type="button" className="link-btn" onClick={() => navigate('/settings')}>Edit preferences →</button>
          </div>
          <div className={`hero-ai ${aiStatus?.configured ? 'on' : 'off'}`}>
            <BrainCircuit size={16} />
            <div><strong>{aiStatus?.configured ? `AI connected · ${aiStatus.model}` : 'AI not configured'}</strong><span className="small">{aiStatus?.configured ? `${aiStatus.monthlyUsed}/${aiStatus.monthlyLimit} requests used this month` : 'Catalog and tools work. Add a server key for AI.'}</span></div>
          </div>
        </div>
      </div>

      <div className="metric-grid">
        {cards.map((c) => <button type="button" key={c.label} className="metric-card" onClick={c.onClick} disabled={!c.onClick}><div className={`metric-icon tone-${c.tone}`}>{c.icon}</div><div className="metric-label">{c.label}</div><div className="metric-value">{c.value}</div><div className="metric-hint">{c.hint}</div></button>)}
      </div>

      <div className="section-head"><div><h2>Personalized Recommendations</h2><p className="muted">Built from your discovery profile, opportunity scores and dismissed items. These are planning matches, not verified advice.</p></div>{dismissed.length > 0 && <button type="button" className="btn btn-secondary btn-sm" onClick={restoreDismissed}>Restore dismissed ({dismissed.length})</button>}</div>
      {recommendations.length === 0 ? <EmptyState icon={<Sparkles size={22} />} title="No recommendations left" text="Restore dismissed recommendations or adjust your discovery profile." action={<button type="button" className="btn btn-secondary" onClick={restoreDismissed}>Restore dismissed</button>} /> : (
        <div className="rec-grid">
          {recommendations.map((r) => (
            <div key={r.key} className="rec-card">
              <div className="rec-head"><Badge tone={r.key === 'overall' ? 'emerald' : 'blue'}>{r.label}</Badge><span className="rec-match">{r.match}% match</span></div>
              <button type="button" className="rec-title" onClick={() => navigate(`/idea/${r.idea.id}`)}>{r.idea.name}</button>
              <p className="small muted rec-reason">{r.reason}</p>
              <div className="rec-foot"><span><strong>{formatMoney(r.idea.profitLow)}–{formatMoney(r.idea.profitHigh)}</strong>/mo modeled profit</span><button type="button" className="icon-btn icon-btn-sm" title="Dismiss this recommendation" onClick={() => dismissRec(r.idea.id, r.key)}><X size={14} /></button></div>
            </div>
          ))}
        </div>
      )}

      <div className="chart-grid chart-grid-2">
        <section className="card chart-card">
          <div className="card-head"><div><h3>Top 10 Business Opportunities</h3><p className="muted small">Weighted score out of 100 using your current scoring weights. Click a bar to open the profile.</p></div><Badge tone="emerald">Scored 0–100</Badge></div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={scoreData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }} onClick={(state: any) => { const id = state?.activePayload?.[0]?.payload?.id; if (id) navigate(`/idea/${id}`); }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tick={axisStyle} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={132} tick={axisStyle} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(16,185,129,0.06)' }} />
              <Bar dataKey="score" name="Opportunity score" radius={[0, 6, 6, 0]} cursor="pointer">{scoreData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section className="card chart-card">
          <div className="card-head"><div><h3>Monthly Profit Potential</h3><p className="muted small">Modeled monthly profit range for the highest potential businesses. Estimates, not guarantees.</p></div><Badge tone="emerald">USD / month</Badge></div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={topProfit} margin={{ top: 4, right: 8, left: 0, bottom: 28 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis dataKey="name" tick={{ ...axisStyle, fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={50} axisLine={false} tickLine={false} />
              <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value: any, name: any) => [formatMoney(Number(value)), name === 'low' ? 'Profit low' : 'Profit high']} cursor={{ fill: 'rgba(16,185,129,0.06)' }} />
              <Bar dataKey="high" name="high" radius={[6, 6, 0, 0]} onClick={(d: any) => d?.id && navigate(`/idea/${d.id}`)} cursor="pointer">{topProfit.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>

      <div className="chart-grid chart-grid-2">
        <section className="card chart-card">
          <div className="card-head"><div><h3>Startup Cost Comparison</h3><p className="muted small">Modeled cash needed to launch, shown for the eight highest-scoring businesses.</p></div><Badge tone="blue">Startup cost</Badge></div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={costData} margin={{ top: 4, right: 8, left: 0, bottom: 28 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis dataKey="name" tick={{ ...axisStyle, fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={50} axisLine={false} tickLine={false} />
              <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value: any, name: any) => [formatMoney(Number(value)), name === 'cost' ? 'Startup cost' : 'Monthly overhead']} cursor={{ fill: 'rgba(59,130,246,0.06)' }} />
              <Bar dataKey="cost" name="cost" fill="#3b82f6" radius={[6, 6, 0, 0]} onClick={(d: any) => d?.id && navigate(`/idea/${d.id}`)} cursor="pointer" />
              <Bar dataKey="overhead" name="overhead" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section className="card">
          <div className="card-head"><div><h3>Automation Potential</h3><p className="muted small">How much of the work can be handled or supported by AI and software.</p></div><button type="button" className="link-btn" onClick={() => navigate('/automation')}>Automation Strategist <ArrowRight size={13} /></button></div>
          <div className="bar-list">{automationTop.map((i) => <button type="button" key={i.id} className="bar-row" onClick={() => navigate(`/idea/${i.id}`)}><div className="bar-row-head"><span>{i.name}</span><strong className="text-blue">{i.automation}/100</strong></div><div className="progress"><div className="progress-fill blue" style={{ width: `${i.automation}%` }} /></div><div className="small muted">{i.ownerHours} owner hrs/week after establishment · leverage {i.subScores.leverage}/100</div></button>)}</div>
        </section>
      </div>

      <div className="chart-grid chart-grid-2">
        <section className="card">
          <div className="card-head"><div><h3>Recurring Revenue Potential</h3><p className="muted small">How naturally each model produces repeat monthly payments.</p></div><button type="button" className="link-btn" onClick={() => navigate('/finance')}>Model recurring revenue <ArrowRight size={13} /></button></div>
          <div className="bar-list">{recurringTop.map((i) => <button type="button" key={i.id} className="bar-row" onClick={() => navigate(`/idea/${i.id}`)}><div className="bar-row-head"><span>{i.name}</span><strong className="text-emerald">{i.subScores.recurring}/100</strong></div><div className="progress"><div className="progress-fill" style={{ width: `${i.subScores.recurring}%` }} /></div><div className="small muted">{i.priceLabel} · {i.billingFrequency}</div></button>)}</div>
        </section>
        <section className="card">
          <div className="card-head"><div><h3>Business Launch Progress</h3><p className="muted small">Task completion across your active projects.</p></div><button type="button" className="link-btn" onClick={() => navigate('/projects')}>All projects <ArrowRight size={13} /></button></div>
          {loading ? <div className="loading-block"><span className="spinner" />Loading projects…</div> : metrics.activeProjects.length === 0 ? <EmptyState icon={<Rocket size={22} />} title="No active projects yet" text="Open any opportunity and choose “Start Business Project” to create a launch workspace." action={<button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/finder')}><Search size={15} />Find an opportunity</button>} /> : (
            <div className="bar-list">{metrics.activeProjects.slice(0, 5).map((p) => { const progress = p.taskTotal ? Math.round((p.taskDone / p.taskTotal) * 100) : 0; return <button type="button" key={p.id} className="bar-row" onClick={() => navigate(`/projects/${p.id}`)}><div className="bar-row-head"><span>{p.name}</span><strong>{progress}%</strong></div><div className="progress"><div className="progress-fill" style={{ width: `${progress}%` }} /></div><div className="small muted"><Badge tone="blue">{p.status}</Badge> {p.taskDone}/{p.taskTotal} tasks · checklist {p.checklistDone}/{p.checklistTotal}</div></button>; })}</div>
          )}
        </section>
      </div>

      <div className="section-head"><div><h2>Recently Generated Ideas</h2><p className="muted">AI-generated ideas appear here with a clear “AI-generated estimate” label and are saved to your workspace.</p></div><button type="button" className="link-btn" onClick={() => navigate('/generator')}>Open generator <ArrowRight size={13} /></button></div>
      {recentlyGenerated.length === 0 ? <EmptyState icon={<BrainCircuit size={22} />} title="No AI-generated ideas yet" text={aiStatus?.configured ? 'Use the AI Business Idea Generator to create specific ideas from your requirements.' : 'AI is not configured. Add a server API key in .env to generate ideas. The curated catalog works without AI.'} action={<button type="button" className="btn btn-secondary" onClick={() => navigate('/generator')}>Open AI Idea Generator</button>} /> : <div className="opp-grid">{recentlyGenerated.map((i) => <OpportunityCard key={i.id} idea={i} compact />)}</div>}

      <div className="chart-grid chart-grid-2">
        <section className="card">
          <div className="card-head"><div><h3>Saved Opportunities</h3><p className="muted small">Your bookmarked ideas, ranked by your current score.</p></div><button type="button" className="link-btn" onClick={() => navigate('/saved')}>View saved <ArrowRight size={13} /></button></div>
          {savedIdeas.length === 0 ? <EmptyState icon={<Target size={22} />} title="Nothing saved yet" text="Save ideas from the finder or any opportunity card." /> : <div className="mini-list">{savedIdeas.slice(0, 5).map((i) => <MiniIdeaRow key={i.id} idea={i} score={scoreIdea(i, preferences.weights)} onClick={() => navigate(`/idea/${i.id}`)} />)}</div>}
        </section>
        <section className="card">
          <div className="card-head"><div><h3>Active Business Projects</h3><p className="muted small">Open a project to manage tasks, money, milestones and launch progress.</p></div></div>
          {metrics.activeProjects.length === 0 ? <EmptyState icon={<Building2 size={22} />} title="No active projects" text="Turn any idea into a project workspace." /> : <div className="mini-list">{metrics.activeProjects.slice(0, 4).map((p) => { const progress = p.taskTotal ? Math.round((p.taskDone / p.taskTotal) * 100) : 0; return <button type="button" key={p.id} className="mini-idea-row" onClick={() => navigate(`/projects/${p.id}`)}><span className="mini-idea-main"><strong>{p.name}</strong><span className="small muted">{p.ideaName} · launch {p.launchDate || 'not set'}</span></span><span className="mini-idea-right"><Badge tone="blue">{p.status}</Badge><span className="mini-score">{progress}%</span></span></button>; })}</div>}
        </section>
      </div>
      <p className="footnote"><CircleDollarSign size={13} /> All financial ranges, margins, scores and demand labels in the curated catalog are transparent planning estimates. They are not verified market data and not a guarantee of income.</p>
    </div>
  );
}

function short(name: string) {
  if (name.length <= 28) return name;
  return name.slice(0, 26).trim() + '…';
}
