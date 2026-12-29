import { useState } from 'react';
import { ArrowUpRight, BarChart3, Bookmark, BookmarkCheck, Bot, FileText, GitCompareArrows, Rocket, Sparkles } from 'lucide-react';
import type { Idea } from '../types';
import { useApp } from '../state';
import { scoreIdea, scoreLabel, startupScoreFrom, overheadScoreFrom, profitScoreFrom, toneForScore } from '../lib/scoring';
import { automationLevel, ownerTimeBucket, launchBucket, riskTone } from '../lib/scoring';
import { formatMoney, formatPct } from '../lib/finance';
import { addCompareId } from '../lib/compareStore';
import { api, errorMessage } from '../lib/api';
import { Badge, ScoreRing, SourceBadge } from './ui';

export function OpportunityCard({ idea, compact = false }: { idea: Idea; compact?: boolean }) {
  const { preferences, savedIds, toggleSaved, navigate, toast } = useApp();
  const [starting, setStarting] = useState(false);
  const score = scoreIdea(idea, preferences.weights);
  const isSaved = savedIds.includes(idea.id);

  async function startProject() {
    setStarting(true);
    try {
      const res = await api.post('/api/projects', { ideaId: idea.id });
      toast('Business project created with launch tasks.');
      navigate(`/projects/${res.project.id}`);
    } catch (err) { toast(errorMessage(err), 'error'); setStarting(false); }
  }

  function compare() {
    const res = addCompareId(idea.id);
    if (!res.ok) { toast(res.reason || 'Could not add to comparison.', 'error'); return; }
    toast('Added to comparison.'); navigate('/compare');
  }

  return (
    <article className={`opp-card ${compact ? 'opp-card-compact' : ''}`}>
      <div className="opp-top">
        <div className="opp-tags">
          <Badge tone={idea.category.includes('AI') ? 'blue' : idea.category.includes('Human') ? 'violet' : 'neutral'}>{idea.category}</Badge>
          <SourceBadge source={idea.source} />
        </div>
        <div className="opp-score">
          <div className="opp-score-text"><span className={`score-class ${toneForScore(score) === 'emerald' ? 'text-emerald' : toneForScore(score) === 'amber' ? 'text-amber' : 'text-red'}`}>{scoreLabel(score).label.replace(' Opportunity', '')}</span><span className="small muted">Opportunity score</span></div>
          <ScoreRing score={score} size={58} stroke={5} />
        </div>
      </div>
      <button type="button" className="opp-title-link" onClick={() => navigate(`/idea/${idea.id}`)}><h3>{idea.name}</h3></button>
      <p className="opp-desc">{idea.description}</p>
      <div className="opp-metrics">
        <div><span>Startup cost</span><strong>{formatMoney(idea.startupCost)}</strong></div>
        <div><span>Monthly overhead</span><strong>{formatMoney(idea.monthlyOverhead)}</strong></div>
        <div><span>Monthly revenue</span><strong>{formatMoney(idea.revenueLow)}–{formatMoney(idea.revenueHigh)}</strong></div>
        <div><span>Monthly profit</span><strong className="text-emerald">{formatMoney(idea.profitLow)}–{formatMoney(idea.profitHigh)}</strong></div>
        <div><span>Profit margin</span><strong>{formatPct(idea.margin, 1)}</strong></div>
        <div><span>Owner time</span><strong>{idea.ownerHours} hrs/week</strong></div>
        <div><span>Launch time</span><strong>{idea.launchDays} days</strong></div>
        <div><span>Automation</span><strong className="text-blue">{idea.automation}/100</strong></div>
      </div>
      <div className="opp-badges">
        <Badge tone={riskTone(idea.risk)}>{idea.risk} risk</Badge>
        <Badge tone={idea.subScores.recurring >= 85 ? 'emerald' : idea.subScores.recurring >= 65 ? 'amber' : 'red'}>{idea.subScores.recurring >= 85 ? 'Strong recurring revenue' : idea.subScores.recurring >= 65 ? 'Moderate recurring revenue' : 'Weak recurring revenue'}</Badge>
        <Badge tone={idea.subScores.scalability >= 80 ? 'emerald' : 'amber'}>Scalability {idea.subScores.scalability}</Badge>
        <Badge tone="blue" title={`Automation level: ${automationLevel(idea.automation)}`}>{automationLevel(idea.automation)}</Badge>
        <Badge tone="neutral" title={`Owner time: ${ownerTimeBucket(idea.ownerHours)}; launch: ${launchBucket(idea.launchDays)}`}>{idea.skill}</Badge>
      </div>
      <div className="opp-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/idea/${idea.id}`)}><ArrowUpRight size={15} />View Full Business</button>
        <button type="button" className={`btn btn-sm ${isSaved ? 'btn-saved' : 'btn-secondary'}`} onClick={() => void toggleSaved(idea.id)}>{isSaved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}{isSaved ? 'Saved' : 'Save Idea'}</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={compare}><GitCompareArrows size={15} />Compare</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/plans?idea=${idea.id}&new=1`)}><FileText size={15} />Generate Business Plan</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/assistant?idea=${idea.id}`)}><Bot size={15} />Ask AI About This Idea</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={startProject} disabled={starting}>{starting ? <span className="spinner spinner-sm" /> : <Rocket size={15} />}Start Business Project</button>
      </div>
      {!compact && <div className="opp-foot"><span><BarChart3 size={13} /> Profit score {idea.subScores.profit} · Cost score {startupScoreFrom(idea.startupCost)} · Overhead score {overheadScoreFrom(idea.monthlyOverhead)}</span><span><Sparkles size={13} /> Estimates only · not a profit guarantee</span></div>}
    </article>
  );
}

export function MiniIdeaRow({ idea, rank, score, onClick, right }: { idea: Idea; rank?: number; score?: number; onClick?: () => void; right?: React.ReactNode }) {
  return (
    <button type="button" className="mini-idea-row" onClick={onClick}>
      {typeof rank === 'number' && <span className="rank-num">{rank}</span>}
      <span className="mini-idea-main"><strong>{idea.name}</strong><span className="small muted">{idea.category} · {formatMoney(idea.startupCost)} startup · {idea.ownerHours} hrs/wk</span></span>
      <span className="mini-idea-right">{typeof score === 'number' && <span className="mini-score">{score}</span>}{right}</span>
    </button>
  );
}
