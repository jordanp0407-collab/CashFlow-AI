import { useMemo, useState } from 'react';
import { ArrowUpRight, Bookmark, BookmarkCheck, Flame, GitCompareArrows, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../state';
import { Badge, PageHeader, RiskBadge, ScoreRing, SourceBadge } from '../components/ui';
import { SORT_OPTIONS, scoreIdea, scoreLabel, sortIdeas } from '../lib/scoring';
import { formatMoney, formatPct } from '../lib/finance';
import { automationLevel } from '../lib/scoring';
import { addCompareId } from '../lib/compareStore';

export function TopRanked() {
  const { ideas, preferences, savedIds, toggleSaved, navigate, toast } = useApp();
  const [sort, setSort] = useState('score');
  const ranked = useMemo(() => sortIdeas(ideas, sort, preferences.weights), [ideas, sort, preferences.weights]);
  const top3 = ranked.slice(0, 3);

  function compare(id: string) {
    const res = addCompareId(id);
    if (!res.ok) { toast(res.reason || 'Comparison is full.', 'error'); return; }
    toast('Added to comparison.'); navigate('/compare');
  }

  return (
    <div className="page">
      <PageHeader eyebrow="Top Ranked Businesses" title="Ranked by transparent math" subtitle="Every score is the weighted average of 11 category scores out of 100. Change the weights to match your priorities. High scores are not profit guarantees." actions={<><button type="button" className="btn btn-secondary" onClick={() => navigate('/settings')}><SlidersHorizontal size={15} />Customize scoring weights</button><select className="compact-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort opportunities">{SORT_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></>} />

      <div className="podium-grid">
        {top3.map((idea, idx) => {
          const score = scoreIdea(idea, preferences.weights);
          const saved = savedIds.includes(idea.id);
          return (
            <article key={idea.id} className={`podium-card podium-${idx + 1}`}>
              <div className="podium-rank"><Flame size={16} /> #{idx + 1} {idx === 0 ? 'Top opportunity' : idx === 1 ? 'Runner-up' : 'Third place'}</div>
              <div className="podium-main"><div><SourceBadge source={idea.source} /><h3>{idea.name}</h3><p className="muted small">{idea.description}</p></div><ScoreRing score={score} size={82} stroke={7} /></div>
              <div className="podium-metrics"><div><span>Startup</span><strong>{formatMoney(idea.startupCost)}</strong></div><div><span>Monthly profit</span><strong className="text-emerald">{formatMoney(idea.profitLow)}–{formatMoney(idea.profitHigh)}</strong></div><div><span>Margin</span><strong>{formatPct(idea.margin, 1)}</strong></div><div><span>Owner time</span><strong>{idea.ownerHours} hrs/wk</strong></div></div>
              <div className="podium-foot"><Badge tone={scoreLabel(score).tone === 'emerald' ? 'emerald' : scoreLabel(score).tone === 'blue' ? 'blue' : 'amber'}>{scoreLabel(score).label}</Badge><div className="row-gap"><button type="button" className="btn btn-secondary btn-sm" onClick={() => void toggleSaved(idea.id)}>{saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}{saved ? 'Saved' : 'Save'}</button><button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/idea/${idea.id}`)}>View profile <ArrowUpRight size={14} /></button></div></div>
            </article>
          );
        })}
      </div>

      <section className="card table-card">
        <div className="card-head"><div><h3>All {ranked.length} opportunities</h3><p className="muted small">Results sorted by “{SORT_OPTIONS.find((o) => o.key === sort)?.label}”.</p></div></div>
        <div className="table-scroll">
          <table className="data-table rank-table">
            <thead><tr><th>#</th><th>Business</th><th>Score</th><th>Startup</th><th>Overhead</th><th>Monthly profit</th><th>Margin</th><th>Automation</th><th>Recurring</th><th>Scalability</th><th>Risk</th><th>Launch</th><th>Owner hrs</th><th>Actions</th></tr></thead>
            <tbody>
              {ranked.map((idea, idx) => {
                const score = scoreIdea(idea, preferences.weights);
                const saved = savedIds.includes(idea.id);
                return (
                  <tr key={idea.id}>
                    <td className="rank-cell">{idx + 1}</td>
                    <td className="biz-cell"><button type="button" className="link-strong" onClick={() => navigate(`/idea/${idea.id}`)}>{idea.name}</button><div className="row-gap wrap"><Badge tone="neutral">{idea.category}</Badge><SourceBadge source={idea.source} /></div></td>
                    <td><div className="table-score"><ScoreRing score={score} size={42} stroke={4} /><span className="small muted">{scoreLabel(score).label.replace(' Opportunity', '')}</span></div></td>
                    <td>{formatMoney(idea.startupCost)}</td>
                    <td>{formatMoney(idea.monthlyOverhead)}</td>
                    <td className="text-emerald"><strong>{formatMoney(idea.profitLow)}–{formatMoney(idea.profitHigh)}</strong></td>
                    <td>{formatPct(idea.margin, 1)}</td>
                    <td><span className="text-blue">{idea.automation}/100</span><div className="small muted">{automationLevel(idea.automation)}</div></td>
                    <td>{idea.subScores.recurring}/100</td>
                    <td>{idea.subScores.scalability}/100</td>
                    <td><RiskBadge risk={idea.risk} /></td>
                    <td>{idea.launchDays} days</td>
                    <td>{idea.ownerHours}</td>
                    <td><div className="row-gap"><button type="button" className="icon-btn icon-btn-sm" title={saved ? 'Remove from saved' : 'Save idea'} onClick={() => void toggleSaved(idea.id)}>{saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}</button><button type="button" className="icon-btn icon-btn-sm" title="Add to comparison" onClick={() => compare(idea.id)}><GitCompareArrows size={15} /></button><button type="button" className="icon-btn icon-btn-sm" title="Open full business profile" onClick={() => navigate(`/idea/${idea.id}`)}><ArrowUpRight size={15} /></button></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="footnote">Score = Σ(category score × weight) ÷ Σ(weights). Default weights add to 100: profit 15, startup 10, overhead 10, automation 15, leverage 10, scalability 10, recurring 10, demand 5, competition 5, launch 5, sustainability 5. Custom weights are normalized automatically.</p>
    </div>
  );
}
