import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bookmark, BookOpen, Bot, BrainCircuit, CheckCircle2, Download, FileText, ListChecks, Megaphone, Rocket, Search, SlidersHorizontal, Sparkles, Target, TrendingUp, Users, Wand2, X } from 'lucide-react';
import { useApp } from '../state';
import type { BusinessProfile, Idea } from '../types';
import { scoreIdea, scoreLabel, explainScore } from '../lib/scoring';
import { formatMoney, formatPct } from '../lib/finance';
import { addCompareId } from '../lib/compareStore';
import { api, errorMessage } from '../lib/api';
import { Badge, EmptyState, ErrorBanner, InfoNote, LoadingBlock, ScoreRing, SourceBadge, CopyButton } from '../components/ui';
import { downloadMarkdown, downloadPdf, type ExportDoc } from '../lib/export';

const SECTIONS = [
  ['overview', 'Overview'], ['how', 'How it works'], ['market', 'Market analysis'], ['customer', 'Target customer'], ['model', 'Business model'], ['startup', 'Startup costs'], ['expenses', 'Monthly expenses'], ['pricing', 'Pricing tiers'], ['revenue', 'Revenue scenarios'], ['automation', 'Automation plan'], ['leverage', 'Human leverage'], ['risks', 'Risks'], ['scaling', 'Scaling roadmap'], ['validation', 'Validation & testing'],
];

function Bullets({ items }: { items: string[] }) { return <ul className="bullet-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>; }

export function IdeaProfile() {
  const { route, ideas, savedIds, preferences, toggleSaved, navigate, toast, updateIdea } = useApp();
  const id = route.parts[1] ?? '';
  const cached = ideas.find((i) => i.id === id);
  const [idea, setIdea] = useState<Idea | null>(cached ?? null);
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [active, setActive] = useState('overview');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const saved = savedIds.includes(id);

  async function load() {
    setLoading(true); setError('');
    try {
      const res = await api.get(`/api/ideas/${id}`);
      setIdea(res.idea); setProfile(res.profile); updateIdea(res.idea);
      const proj = await api.get('/api/projects').catch(() => ({ projects: [] }));
      setProjectId(proj.projects.find((p: any) => p.ideaId === id)?.id ?? null);
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }
  useEffect(() => { setIdea(cached ?? null); void load(); }, [id]);

  useEffect(() => {
    const onScroll = () => {
      if (!scrollRef.current) return;
      const top = scrollRef.current.getBoundingClientRect().top + 120;
      let current = SECTIONS[0][0];
      for (const [key] of SECTIONS) { const el = document.getElementById(`sec-${key}`); if (el && el.getBoundingClientRect().top <= top) current = key; }
      setActive(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [profile]);

  function jump(key: string) { setActive(key); document.getElementById(`sec-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  async function startProject() {
    if (projectId) { navigate(`/projects/${projectId}`); return; }
    setStarting(true);
    try { const res = await api.post('/api/projects', { ideaId: id }); const pid = res.project.id; setProjectId(pid); toast('Business project created with a starter task list and launch checklist.'); navigate(`/projects/${pid}`); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setStarting(false); }
  }
  function compare() { const res = addCompareId(id); if (!res.ok) { toast(res.reason ?? 'Compare list is full.', 'error'); return; } toast('Added to compare. Choose up to five businesses.'); navigate('/compare'); }

  const score = idea ? scoreIdea(idea, preferences.weights) : 0;
  const verdict = scoreLabel(score);

  function buildDoc(): ExportDoc {
    if (!idea || !profile) throw new Error('Profile not loaded');
    const p = profile;
    return {
      title: `${idea.name} — Business Opportunity Profile`, subtitle: `${idea.category} · ${idea.businessModel} · Score ${score}/100 (${verdict.label})`,
      meta: [{ label: 'Startup cost', value: formatMoney(idea.startupCost) }, { label: 'Monthly overhead', value: formatMoney(idea.monthlyOverhead) }, { label: 'Price', value: idea.priceLabel }, { label: 'Monthly revenue range', value: `${formatMoney(idea.revenueLow)} – ${formatMoney(idea.revenueHigh)}` }, { label: 'Monthly profit range', value: `${formatMoney(idea.profitLow)} – ${formatMoney(idea.profitHigh)}` }, { label: 'Source', value: idea.source === 'seed' ? 'Curated model' : idea.source === 'ai' ? 'AI estimate' : 'Optimized' }],
      sections: [
        { heading: '1. Overview', content: `**Summary:** ${p.overview.summary}\n\n- **Model:** ${p.overview.model}\n- **Industry:** ${p.overview.industry}\n- **Audience:** ${p.overview.audience}\n- **Problem:** ${p.overview.problem}\n- **Solution:** ${p.overview.solution}\n- **Unique advantage:** ${p.overview.usp}` },
        { heading: '2. How it works', content: p.howItWorks.map((s) => `${s.step}. **${s.title}:** ${s.detail}`).join('\n') },
        { heading: '3. Market analysis (planning hypothesis)', content: `**Industry overview:** ${p.market.industryOverview}\n\n**Demand hypothesis:** ${p.market.demand}\n\n**Buying behavior:** ${p.market.buyingBehavior}\n\n**Saturation:** ${p.market.saturation}\n\n**Seasonality:** ${p.market.seasonality}\n\n**Geography:** ${p.market.geography}\n\n**Evidence note:** ${p.market.evidenceNote}\n\n**Customer needs**\n${p.market.customerNeeds.map((x) => `- ${x}`).join('\n')}\n\n**Trends to check**\n${p.market.trends.map((x) => `- ${x}`).join('\n')}\n\n**Competitor categories**\n${p.market.competitorCategories.map((x) => `- ${x}`).join('\n')}\n\n**Possible advantages**\n${p.market.advantages.map((x) => `- ${x}`).join('\n')}\n\n**Entry barriers**\n${p.market.entryBarriers.map((x) => `- ${x}`).join('\n')}\n\n**Gaps to test**\n${p.market.gaps.map((x) => `- ${x}`).join('\n')}` },
        { heading: '4. Target customer', content: `**Ideal type:** ${p.targetCustomer.idealType}\n\n**Demographics:** ${p.targetCustomer.demographics}\n\n**Pain points**\n${p.targetCustomer.painPoints.map((x) => `- ${x}`).join('\n')}\n\n**Motivations**\n${p.targetCustomer.motivations.map((x) => `- ${x}`).join('\n')}\n\n**Where to find them**\n${p.targetCustomer.whereToFind.map((x) => `- ${x}`).join('\n')}\n\n**Decision process:** ${p.targetCustomer.decisionProcess.join(' → ')}\n\n**Sales approach:** ${p.targetCustomer.salesApproach}\n\n**Objections and responses**\n${p.targetCustomer.objections.map((o) => `- **${o.objection}** → ${o.response}`).join('\n')}` },
        { heading: '5. Business model', content: `- **Sells:** ${p.businessModel.sells}\n- **Buyer:** ${p.businessModel.buyer}\n- **Price:** ${p.businessModel.price}\n- **Frequency:** ${p.businessModel.frequency}\n- **Delivery:** ${p.businessModel.delivery}\n- **Profit mechanism:** ${p.businessModel.profitMechanism}\n- **Recurring logic:** ${p.businessModel.recurringLogic}\n\n**Upsells:** ${p.businessModel.upsells.join('; ')}\n\n**Cross-sells:** ${p.businessModel.crossSells.join('; ')}\n\n**Premium packages:** ${p.businessModel.premiumPackages.join('; ')}` },
        { heading: '6. Startup costs', content: `**Total estimated:** ${formatMoney(p.startup.total)}\n\n${p.startup.items.map((it) => `- ${it.essential ? '**Essential**' : 'Optional'}: ${it.item} — ${formatMoney(it.cost)}. ${it.note}`).join('\n')}\n\n**Registration:** ${p.startup.registration}\n\n**Structure:** ${p.startup.structure}\n\n**Software:** ${p.startup.software.join(', ')}\n\n**AI tools:** ${p.startup.aiTools.join(', ')}\n\n**Website:** ${p.startup.website}\n\n**Payments:** ${p.startup.payments}\n\n**Insurance & licensing:** ${p.startup.insurance} ${p.startup.licensing}\n\n**Skills to learn or buy:** ${p.startup.skills.join('; ')}\n\n**Working capital:** ${p.startup.workingCapital}` },
        { heading: '7. Monthly expenses', content: `**Total estimated monthly overhead:** ${formatMoney(p.monthlyExpenses.total)}\n\n${p.monthlyExpenses.items.map((it) => `- **${it.category}:** ${formatMoney(it.amount)} — ${it.note}`).join('\n')}` },
        { heading: '8. Pricing tiers', content: idea.tiers.map((t) => `### ${t.name} — ${formatMoney(t.price)}\n- **Features:** ${t.features.join('; ')}\n- **Benefits:** ${t.benefits.join('; ')}\n- **Estimated fulfillment cost:** ${formatMoney(t.fulfillmentCost)} → modeled margin ${formatPct(t.margin, 1)}\n- **Ideal customer:** ${t.idealCustomer}\n- **Upgrade path:** ${t.upgrade}`).join('\n\n') },
        { heading: '9. Revenue scenarios', content: p.revenueScenarios.map((s) => `### ${s.name}\n- Customers: ${s.customers}\n- Monthly revenue: ${formatMoney(s.revenue)}\n- Monthly expenses: ${formatMoney(s.expenses)}\n- Monthly profit: ${formatMoney(s.profit)}\n- Assumptions: ${s.assumptions}`).join('\n\n') },
        { heading: '10. Automation plan', content: p.automation.map((a, i) => `${i + 1}. **${a.task}** (${a.category}) — Trigger: ${a.trigger}. Tools: ${a.tools.join(', ')}. Est. ${a.hoursSaved} hrs/week saved, $${a.monthlyCost}/mo cost. Human approval: ${a.humanApproval}`).join('\n') },
        { heading: '11. Human leverage plan', content: `**Hiring order:** ${p.leverage.hiringOrder.join(' → ')}\n\n${p.leverage.roles.map((r) => `### ${r.position} (${r.type}) — $${r.monthlyCost.toLocaleString()}/month, ${r.hours} hrs/month\n- Responsibilities: ${r.responsibilities.join('; ')}\n- Skills: ${r.skills.join('; ')}\n- Quality control: ${r.qualityControl}`).join('\n\n')}\n\n**Owner keeps:** ${p.leverage.ownerResponsibilities.join('; ')}` },
        { heading: '12. Risks', content: p.risks.map((r) => `- **${r.category} (${r.severity}):** ${r.description} → **Mitigation:** ${r.mitigation}`).join('\n') },
        { heading: '13. Scaling roadmap', content: p.scaling.map((s) => `### ${s.stage} — about ${s.customers} customers, ${formatMoney(s.revenue)}/mo revenue\n- Staffing: ${s.staffing}\n- Marketing: ${s.marketing}\n- Automation: ${s.automation}\n- Expenses: ${formatMoney(s.expenses)}/mo\n- Operations: ${s.operations}\n- Owner time: ${s.ownerTime}`).join('\n\n') },
        { heading: '14. Validation & testing', content: `**Preliminary rule-based score:** ${p.validation.score}/100\n\n${p.validation.note}\n\n**Key assumptions**\n${p.validation.keyAssumptions.map((x) => `- ${x}`).join('\n')}\n\n**Biggest unknowns**\n${p.validation.biggestUnknowns.map((x) => `- ${x}`).join('\n')}\n\n**Low-cost experiments**\n${p.validation.experiments.map((e) => `- **${e.name}** (${formatMoney(e.budget)}, ${e.duration}): ${e.method} Pass: ${e.success} Fail: ${e.failure}`).join('\n')}\n\n**Next step:** ${p.validation.nextStep}` },
      ],
      limitations: ['Market, demand, risk and score values are planning estimates or curated models, not verified research. Confirm with real customers and local rules.'],
    };
  }
  async function exportProfile(kind: 'pdf' | 'md') { try { const doc = buildDoc(); if (kind === 'pdf') await downloadPdf(doc); else downloadMarkdown(doc); toast(`Profile exported as ${kind === 'pdf' ? 'PDF' : 'Markdown'}.`); } catch (err) { toast(errorMessage(err), 'error'); } }

  if (loading && !profile) return <div className="page"><LoadingBlock label="Building the full business profile…" /></div>;
  if (error && !profile) return <div className="page"><ErrorBanner message={error} onRetry={() => void load()} /><button type="button" className="btn btn-secondary" onClick={() => navigate('/finder')}>Back to Finder</button></div>;
  if (!idea || !profile) return <div className="page"><EmptyState icon={<Search size={24} />} title="Business not found" text="This opportunity may have been deleted." action={<button type="button" className="btn btn-primary" onClick={() => navigate('/finder')}>Open Finder</button>} /></div>;
  const p = profile; const breakdown = explainScore(idea, preferences.weights);

  return (
    <div className="page profile-page">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/finder')}>← Back to Finder</button>
      <section className="profile-hero card">
        <div className="profile-hero-main">
          <div className="row-gap wrap"><Badge tone="violet">{idea.category}</Badge><SourceBadge source={idea.source} /><Badge tone="blue">{idea.businessModel}</Badge><Badge tone="neutral">Launch in about {idea.launchDays} days</Badge>{idea.ownerId === null && <Badge tone="neutral">Catalog</Badge>}</div>
          <h1>{idea.name}</h1>
          <p className="profile-desc">{idea.description}</p>
          <div className="profile-usp"><Sparkles size={15} /><span><strong>Unique advantage:</strong> {idea.usp}</span></div>
          <div className="profile-actions">
            <button type="button" className={`btn ${saved ? 'btn-saved' : 'btn-primary'}`} onClick={() => void toggleSaved(id)}>{saved ? <><X size={16} />Remove from Saved</> : <><Bookmark size={16} />Save Idea</>}</button>
            <button type="button" className="btn btn-primary" onClick={() => void startProject()} disabled={starting}>{starting ? <span className="spinner spinner-sm" /> : <Rocket size={16} />}{projectId ? 'Open Business Project' : 'Start Business Project'}</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate(`/plans?idea=${id}&new=1`)}><BookOpen size={16} />Generate Business Plan</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate(`/optimize/${id}`)}><Wand2 size={16} />Optimize with AI</button>
            <button type="button" className="btn btn-secondary" onClick={compare}><SlidersHorizontal size={16} />Add to Compare</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate(`/finance?idea=${id}`)}><TrendingUp size={16} />Financial Model</button>
            <details className="export-menu"><summary className="btn btn-secondary"><Download size={16} />Export profile</summary><div className="export-dropdown"><button type="button" onClick={() => exportProfile('pdf')}>PDF (formatted)</button><button type="button" onClick={() => exportProfile('md')}>Markdown</button></div></details>
          </div>
          <div className="profile-quick-links">
            {[{ label: 'AI Automation Plan', icon: <BrainCircuit size={14} />, to: `/automation?idea=${id}` }, { label: 'Human Leverage Plan', icon: <Users size={14} />, to: `/leverage?idea=${id}` }, { label: 'Market Research', icon: <Search size={14} />, to: `/research?idea=${id}` }, { label: 'Launch Checklist', icon: <ListChecks size={14} />, to: `/checklist?idea=${id}` }, { label: 'Marketing & Sales', icon: <Megaphone size={14} />, to: `/marketing/${id}` }, { label: 'Ask AI Advisor', icon: <Bot size={14} />, to: `/assistant?idea=${id}` }].map((l) => <button key={l.label} type="button" className="quick-link" onClick={() => navigate(l.to)}>{l.icon}{l.label}<ArrowRight size={12} /></button>)}
          </div>
        </div>
        <div className="profile-hero-side">
          <div className="profile-score"><ScoreRing score={score} size={118} /><div><span className="eyebrow">Opportunity score</span><Badge tone={verdict.tone}>{verdict.label}</Badge><p className="small muted">Weighted from 11 sub-scores using your saved weights. A decision aid, not a profit forecast.</p></div></div>
          <div className="profile-key-stats">
            <div><span>Startup cost</span><strong>{formatMoney(idea.startupCost)}</strong></div><div><span>Monthly overhead</span><strong>{formatMoney(idea.monthlyOverhead)}</strong></div><div><span>Price point</span><strong>{idea.priceLabel}</strong><small>{idea.billingFrequency}</small></div><div><span>Est. monthly profit range</span><strong className="text-emerald">{formatMoney(idea.profitLow)} – {formatMoney(idea.profitHigh)}</strong></div><div><span>Est. profit margin</span><strong>{idea.margin}%</strong></div><div><span>Risk</span><strong>{idea.risk}</strong></div><div><span>Owner time after setup</span><strong>{idea.ownerHours} hrs/week</strong></div><div><span>Skill level</span><strong>{idea.skill}</strong></div>
          </div>
          <div className="score-breakdown-mini">{breakdown.rows.map((r: any) => <div key={r.key} className="mini-score-row"><span>{r.label}</span><div className="mini-bar"><div style={{ width: `${r.sub}%` }} /></div><strong>{r.sub}</strong></div>)}</div>
        </div>
      </section>

      <div className="profile-layout">
        <nav className="profile-nav card" aria-label="Profile sections"><h4>Sections</h4>{SECTIONS.map(([key, label], i) => <button type="button" key={key} className={active === key ? 'active' : ''} onClick={() => jump(key)}><span>{i + 1}</span>{label}</button>)}</nav>
        <div className="profile-content">
          <section id="sec-overview" className="card profile-section"><h2>1. Overview</h2><div className="profile-overview-grid"><div><h4>Business model</h4><p>{p.overview.model}</p></div><div><h4>Industry</h4><p>{p.overview.industry}</p></div><div><h4>Target audience</h4><p>{p.overview.audience}</p></div><div><h4>Customer problem</h4><p>{p.overview.problem}</p></div><div><h4>Solution</h4><p>{p.overview.solution}</p></div><div><h4>Unique advantage</h4><p>{p.overview.usp}</p></div></div><p>{p.overview.summary}</p></section>

          <section id="sec-how" className="card profile-section"><h2>2. How it works</h2><div className="how-steps">{p.howItWorks.map((s) => <div key={s.step} className="how-step"><span>{s.step}</span><div><strong>{s.title}</strong><p className="muted">{s.detail}</p></div></div>)}</div></section>

          <section id="sec-market" className="card profile-section"><div className="section-title-row"><h2>3. Market analysis</h2><Badge tone="amber">Planning hypothesis — not verified research</Badge></div><p className="muted small">{p.market.evidenceNote}</p><div className="profile-overview-grid"><div><h4>Industry overview</h4><p>{p.market.industryOverview}</p></div><div><h4>Demand hypothesis</h4><p>{p.market.demand}</p></div><div><h4>Buying behavior</h4><p>{p.market.buyingBehavior}</p></div><div><h4>Saturation</h4><p>{p.market.saturation}</p></div><div><h4>Seasonality</h4><p>{p.market.seasonality}</p></div><div><h4>Geography</h4><p>{p.market.geography}</p></div></div><div className="profile-lists"><div><h4>Customer needs</h4><Bullets items={p.market.customerNeeds} /></div><div><h4>Trends to check</h4><Bullets items={p.market.trends} /></div><div><h4>Competitor categories</h4><Bullets items={p.market.competitorCategories} /></div><div><h4>Possible advantages</h4><Bullets items={p.market.advantages} /></div><div><h4>Entry barriers</h4><Bullets items={p.market.entryBarriers} /></div><div><h4>Gaps to test</h4><Bullets items={p.market.gaps} /></div></div></section>

          <section id="sec-customer" className="card profile-section"><h2>4. Target customer</h2><div className="profile-overview-grid"><div><h4>Ideal customer type</h4><p>{p.targetCustomer.idealType}</p></div><div><h4>Demographics</h4><p>{p.targetCustomer.demographics}</p></div><div><h4>Purchasing behavior</h4><p>{p.targetCustomer.purchasingBehavior}</p></div><div><h4>Sales approach</h4><p>{p.targetCustomer.salesApproach}</p></div></div><div className="profile-lists"><div><h4>Pain points</h4><Bullets items={p.targetCustomer.painPoints} /></div><div><h4>Motivations</h4><Bullets items={p.targetCustomer.motivations} /></div><div><h4>Where to find them</h4><Bullets items={p.targetCustomer.whereToFind} /></div><div><h4>Preferred channels</h4><Bullets items={p.targetCustomer.channels} /></div></div><h4>Decision process</h4><div className="chip-row">{p.targetCustomer.decisionProcess.map((s, i) => <Badge key={s} tone="blue">{i + 1}. {s}</Badge>)}</div><h4 style={{ marginTop: 16 }}>Objections and honest responses</h4><div className="objection-list">{p.targetCustomer.objections.map((o, i) => <div key={i}><strong>“{o.objection}”</strong><p className="muted">{o.response}</p></div>)}</div></section>

          <section id="sec-model" className="card profile-section"><h2>5. Business model</h2><div className="profile-overview-grid"><div><h4>What it sells</h4><p>{p.businessModel.sells}</p></div><div><h4>Who pays</h4><p>{p.businessModel.buyer}</p></div><div><h4>Price</h4><p>{p.businessModel.price}</p></div><div><h4>Billing frequency</h4><p>{p.businessModel.frequency}</p></div><div><h4>Delivery method</h4><p>{p.businessModel.delivery}</p></div><div><h4>How it makes profit</h4><p>{p.businessModel.profitMechanism}</p></div></div><h4>Recurring revenue logic</h4><p>{p.businessModel.recurringLogic}</p><div className="profile-lists"><div><h4>Upsells</h4><Bullets items={p.businessModel.upsells} /></div><div><h4>Cross-sells</h4><Bullets items={p.businessModel.crossSells} /></div><div><h4>Premium packages</h4><Bullets items={p.businessModel.premiumPackages} /></div></div></section>

          <section id="sec-startup" className="card profile-section"><div className="section-title-row"><h2>6. Startup costs</h2><Badge tone="blue">Total {formatMoney(p.startup.total)}</Badge></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Item</th><th>Type</th><th>Cost</th><th>Note</th></tr></thead><tbody>{p.startup.items.map((it, i) => <tr key={i}><td>{it.item}</td><td><Badge tone={it.essential ? 'emerald' : 'neutral'}>{it.essential ? 'Essential' : 'Optional'}</Badge></td><td>{formatMoney(it.cost)}</td><td className="muted">{it.note}</td></tr>)}</tbody><tfoot><tr><td colSpan={2}><strong>Total</strong></td><td><strong>{formatMoney(p.startup.total)}</strong></td><td /></tr></tfoot></table></div><div className="profile-overview-grid"><div><h4>Registration</h4><p>{p.startup.registration}</p></div><div><h4>Structure</h4><p>{p.startup.structure}</p></div><div><h4>Equipment</h4><p>{p.startup.equipment.join('; ')}</p></div><div><h4>Software</h4><p>{p.startup.software.join('; ')}</p></div><div><h4>AI tools</h4><p>{p.startup.aiTools.join('; ')}</p></div><div><h4>Website & domain</h4><p>{p.startup.website} {p.startup.domain}</p></div><div><h4>Payments</h4><p>{p.startup.payments}</p></div><div><h4>Insurance & licensing</h4><p>{p.startup.insurance} {p.startup.licensing}</p></div><div><h4>Skills to learn or buy</h4><p>{p.startup.skills.join('; ')}</p></div><div><h4>Accounts to create</h4><p>{p.startup.accounts.join('; ')}</p></div><div><h4>Marketing materials</h4><p>{p.startup.marketingMaterials.join('; ')}</p></div><div><h4>Working capital</h4><p>{p.startup.workingCapital}</p></div></div><InfoNote tone="warn">Costs are planning estimates. Confirm local prices, registration fees, permits, insurance and taxes before spending. This is not legal or tax advice.</InfoNote></section>

          <section id="sec-expenses" className="card profile-section"><div className="section-title-row"><h2>7. Monthly expenses</h2><Badge tone="blue">Total {formatMoney(p.monthlyExpenses.total)}/mo</Badge></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Category</th><th>Monthly amount</th><th>Note</th></tr></thead><tbody>{p.monthlyExpenses.items.map((it, i) => <tr key={i}><td>{it.category}</td><td>{formatMoney(it.amount)}</td><td className="muted">{it.note}</td></tr>)}</tbody><tfoot><tr><td><strong>Total monthly overhead</strong></td><td><strong>{formatMoney(p.monthlyExpenses.total)}</strong></td><td /></tr></tfoot></table></div></section>

          <section id="sec-pricing" className="card profile-section"><h2>8. Pricing tiers</h2><div className="pricing-grid">{idea.tiers.map((t) => <article key={t.name} className="pricing-card"><div className="row-gap wrap"><h3>{t.name}</h3><Badge tone="emerald">{formatMoney(t.price)}</Badge></div><p className="small muted">Modeled margin {formatPct(t.margin, 1)} · fulfillment cost {formatMoney(t.fulfillmentCost)}</p><h4>Features</h4><Bullets items={t.features} /><h4>Customer benefits</h4><Bullets items={t.benefits} /><p className="small"><strong>Ideal for:</strong> {t.idealCustomer}</p><p className="small"><strong>Upgrade path:</strong> {t.upgrade}</p></article>)}</div></section>

          <section id="sec-revenue" className="card profile-section"><h2>9. Revenue scenarios</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Scenario</th><th>Customers</th><th>Revenue</th><th>Expenses</th><th>Profit</th><th>Assumptions</th></tr></thead><tbody>{p.revenueScenarios.map((s) => <tr key={s.name}><td><strong>{s.name}</strong></td><td>{s.customers}</td><td>{formatMoney(s.revenue)}</td><td>{formatMoney(s.expenses)}</td><td className={s.profit >= 0 ? 'text-emerald' : 'text-red'}><strong>{formatMoney(s.profit)}</strong></td><td className="muted">{s.assumptions}</td></tr>)}</tbody></table></div><InfoNote tone="info">These are modeled estimates built from assumptions. Adjust every number in the <button type="button" className="link-btn" onClick={() => navigate(`/finance?idea=${id}`)}>Financial Projections</button> page.</InfoNote></section>

          <section id="sec-automation" className="card profile-section"><div className="section-title-row"><h2>10. Automation plan</h2><Badge tone="blue">{p.automation.length} workflows</Badge></div><div className="mini-auto-list">{p.automation.map((a, i) => <div key={a.id} className="mini-auto"><span className="phase-number">{i + 1}</span><div><strong>{a.task}</strong><span className="small muted">{a.category} · trigger: {a.trigger} · saves about {a.hoursSaved} hrs/week · ${a.monthlyCost}/mo tools</span><p className="small">{a.automatedWorkflow}</p><p className="small muted"><strong>Human approval:</strong> {a.humanApproval}</p></div></div>)}</div><button type="button" className="btn btn-secondary" onClick={() => navigate(`/automation?idea=${id}`)}>Open full automation plan <ArrowRight size={14} /></button></section>

          <section id="sec-leverage" className="card profile-section"><div className="section-title-row"><h2>11. Human leverage plan</h2><Badge tone="blue">{p.leverage.roles.length} roles</Badge></div><h4>Suggested hiring order</h4><div className="chip-row">{p.leverage.hiringOrder.map((h, i) => <Badge key={h} tone="blue">{i + 1}. {h}</Badge>)}</div><div className="table-wrap" style={{ marginTop: 14 }}><table className="data-table"><thead><tr><th>Role</th><th>Type</th><th>Hours/mo</th><th>Cost/mo</th><th>First responsibility</th></tr></thead><tbody>{p.leverage.roles.map((r) => <tr key={r.id}><td><strong>{r.position}</strong></td><td>{r.type}</td><td>{r.hours}</td><td>{formatMoney(r.monthlyCost)}</td><td className="muted">{r.responsibilities[0]}</td></tr>)}</tbody></table></div><div className="profile-lists" style={{ marginTop: 14 }}><div><h4>SOPs to document</h4><Bullets items={p.leverage.sop} /></div><div><h4>Quality control</h4><Bullets items={p.leverage.qualityControl} /></div><div><h4>Metrics to track</h4><Bullets items={p.leverage.metrics} /></div><div><h4>Owner keeps</h4><Bullets items={p.leverage.ownerResponsibilities} /></div></div><button type="button" className="btn btn-secondary" onClick={() => navigate(`/leverage?idea=${id}`)}>Open full leverage planner <ArrowRight size={14} /></button></section>

          <section id="sec-risks" className="card profile-section"><h2>12. Risks</h2><div className="risk-list">{p.risks.map((r, i) => <div key={i} className="risk-item"><div className="row-gap wrap"><strong>{r.category}</strong><Badge tone={r.severity === 'High' ? 'red' : r.severity === 'Moderate' ? 'amber' : 'emerald'}>{r.severity} risk</Badge></div><p>{r.description}</p><p className="small"><strong>Mitigation:</strong> {r.mitigation}</p></div>)}</div></section>

          <section id="sec-scaling" className="card profile-section"><h2>13. Scaling roadmap</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Stage</th><th>Customers</th><th>Revenue/mo</th><th>Expenses/mo</th><th>Staffing</th><th>Automation</th><th>Owner time</th></tr></thead><tbody>{p.scaling.map((s) => <tr key={s.stage}><td><strong>{s.stage}</strong><p className="small muted">{s.operations}</p></td><td>{s.customers}</td><td>{formatMoney(s.revenue)}</td><td>{formatMoney(s.expenses)}</td><td>{s.staffing}</td><td>{s.automation}</td><td>{s.ownerTime}</td></tr>)}</tbody></table></div></section>

          <section id="sec-validation" className="card profile-section"><div className="section-title-row"><h2>14. Validation & testing</h2><Badge tone="amber">Preliminary · rule-based {p.validation.score}/100</Badge></div><InfoNote tone="warn">{p.validation.note}</InfoNote><div className="profile-lists"><div><h4>Key assumptions</h4><Bullets items={p.validation.keyAssumptions} /></div><div><h4>Biggest unknowns</h4><Bullets items={p.validation.biggestUnknowns} /></div></div><h4>Low-cost experiments</h4><div className="experiment-grid">{p.validation.experiments.map((e) => <div key={e.name} className="experiment-card"><div className="row-gap wrap"><strong>{e.name}</strong><Badge tone="neutral">{formatMoney(e.budget)} · {e.duration}</Badge></div><p className="small">{e.method}</p><p className="small"><span className="text-emerald">Pass:</span> {e.success}</p><p className="small"><span className="text-amber">Fail:</span> {e.failure}</p></div>)}</div><div className="profile-lists" style={{ marginTop: 14 }}><div><h4>Success criteria</h4><Bullets items={p.validation.successCriteria} /></div><div><h4>Stop or change criteria</h4><Bullets items={p.validation.failureCriteria} /></div></div><p><strong>Next step:</strong> {p.validation.nextStep}</p></section>

          <div className="profile-end-actions card"><h3>Ready to go deeper?</h3><div className="row-gap wrap"><button type="button" className="btn btn-primary" onClick={() => navigate(`/plans?idea=${id}&new=1`)}><BookOpen size={15} />Generate Business Plan</button><button type="button" className="btn btn-secondary" onClick={() => navigate(`/finance?idea=${id}`)}><TrendingUp size={15} />Model the finances</button><button type="button" className="btn btn-secondary" onClick={() => void startProject()}><Rocket size={15} />{projectId ? 'Open project workspace' : 'Start project'}</button><button type="button" className="btn btn-secondary" onClick={() => navigate(`/checklist?idea=${id}`)}><CheckCircle2 size={15} />Launch checklist</button></div></div>
        </div>
      </div>
    </div>
  );
}
