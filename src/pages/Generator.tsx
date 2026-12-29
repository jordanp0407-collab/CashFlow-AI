import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Ban, BrainCircuit, CheckCircle2, Loader2, RefreshCw, Rocket, Sparkles, Square, Wand2, XCircle } from 'lucide-react';
import { useApp } from '../state';
import type { Idea } from '../types';
import { api, errorMessage, ApiError } from '../lib/api';
import { OpportunityCard } from '../components/OpportunityCard';
import { AiSetupNotice, Badge, EmptyState, ErrorBanner, InfoNote, PageHeader } from '../components/ui';

const EXAMPLES = [
  'Find me 25 businesses I can start for under $1,000 that have recurring monthly revenue, can be operated primarily through AI or virtual assistants, and have the potential to generate $10,000 in monthly profit.',
  'Give me B2B subscription services for independent dental, veterinary and physiotherapy clinics with monthly overhead under $250 and owner time under 8 hours per week.',
  'Find 10 local service businesses that can be coordinated through contractors and software, with startup costs under $1,500 and strong recurring revenue.',
  'Show me niche digital product subscriptions for owners of independent trade businesses. Avoid general advice blogs and courses.',
];

interface Progress { running: boolean; current: number; total: number; label: string; }

export function Generator() {
  const { ideas, aiStatus, refreshIdeas, refreshAiStatus, updateIdea, toast, navigate } = useApp();
  const [count, setCount] = useState(10);
  const [prompt, setPrompt] = useState(EXAMPLES[0]);
  const [progress, setProgress] = useState<Progress>({ running: false, current: 0, total: 0, label: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const lastAction = useRef<(() => void) | null>(null);

  const generated = useMemo(() => ideas.filter((i) => i.source === 'ai').sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [ideas]);
  const aiReady = Boolean(aiStatus?.configured);

  async function generate(opts: { count: number; prompt: string; mode: 'new' | 'more' | 'different' | 'regenerate'; referenceId?: string; replaceId?: string; label?: string }) {
    if (!aiReady) { setError('AI is not configured. Add GEMINI_API_KEY to the server .env file and restart the app.'); return; }
    setError(''); setNotice(''); lastAction.current = () => void generate(opts);
    const controller = new AbortController(); abortRef.current = controller;
    const batchSize = 10;
    const total = opts.count;
    let done = 0;
    setProgress({ running: true, current: 0, total, label: opts.label || 'Starting generation…' });
    try {
      if (opts.mode === 'regenerate' && opts.replaceId) {
        const res = await api.post('/api/ai/generate-ideas', { count: 1, prompt: opts.prompt, mode: 'regenerate', referenceId: opts.replaceId, replaceId: opts.replaceId }, { signal: controller.signal });
        updateIdea(res.ideas[0]);
        await refreshIdeas();
        setNotice('Idea regenerated in place. Its old version was replaced.');
      } else {
        let generatedNow = 0;
        while (done < total) {
          const want = Math.min(batchSize, total - done);
          setProgress({ running: true, current: done, total, label: `Generating ideas ${done + 1}–${done + want} of ${total}…` });
          const res = await api.post('/api/ai/generate-ideas', { count: want, prompt: opts.prompt, mode: opts.mode, referenceId: opts.referenceId }, { signal: controller.signal });
          generatedNow += res.ideas.length;
          done += want;
          setProgress({ running: true, current: Math.min(done, total), total, label: `Generated ${generatedNow} ideas. Saving to your workspace…` });
          await refreshIdeas();
          if (res.ideas.length < want) break;
        }
        setNotice(`${generatedNow} new ${generatedNow === 1 ? 'idea' : 'ideas'} generated and saved. Each is labeled as an AI estimate. Validate before investing.`);
      }
      await refreshAiStatus();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AI_CANCELLED') { setNotice(`Generation cancelled after ${done} of ${total}. Ideas already saved are kept.`); await refreshIdeas(); }
      else { setError(errorMessage(err)); await refreshIdeas(); }
    } finally {
      setProgress({ running: false, current: done, total, label: '' }); abortRef.current = null; await refreshAiStatus();
    }
  }

  function start() {
    const n = Number(count);
    void generate({ count: n, prompt, mode: 'new' });
  }
  function cancel() { abortRef.current?.abort(); }

  return (
    <div className="page">
      <PageHeader eyebrow="AI Business Idea Generator" title="Specific businesses, built around your requirements" subtitle="AI returns full opportunity models with customers, pricing, costs, automation, risks and scores. Ideas are validated and saved to your private workspace. Long requests run in batches so no single response gets cut off." actions={<Badge tone={aiReady ? 'emerald' : 'amber'}>{aiReady ? `AI ready · ${aiStatus?.model}` : 'AI not configured'}</Badge>} />

      {!aiReady && <AiSetupNotice />}

      <div className="generator-grid">
        <section className="card generator-form">
          <div className="card-head"><div><h3><Wand2 size={18} />Describe your requirements</h3><p className="muted small">Be specific about budget, customer type, model, owner hours and profit goal. The AI will not invent market statistics; it labels estimates.</p></div></div>
          <label className="field"><span>How many ideas?</span><div className="count-options">{[5, 10, 25, 50, 100].map((n) => <button type="button" key={n} className={`count-option ${Number(count) === n ? 'selected' : ''}`} onClick={() => setCount(n)} disabled={progress.running}><strong>{n}</strong><span>ideas</span></button>)}</div></label>
          <label className="field"><span>Custom prompt</span><textarea rows={7} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Describe exactly what you want…" disabled={progress.running} maxLength={3000} /></label>
          <div className="prompt-examples"><span className="small muted">Examples:</span>{EXAMPLES.map((ex, i) => <button type="button" key={i} className="prompt-example" onClick={() => setPrompt(ex)} disabled={progress.running}>{ex.slice(0, 96)}…</button>)}</div>
          {error && <ErrorBanner message={error} onRetry={lastAction.current ? () => lastAction.current?.() : undefined} />}
          {notice && <div className="alert alert-success"><CheckCircle2 size={16} /><span>{notice}</span></div>}
          {progress.running && (
            <div className="generation-progress">
              <div className="progress-head"><span><Loader2 size={15} className="spin" /> {progress.label}</span><strong>{progress.total > 0 ? `${Math.round((progress.current / progress.total) * 100)}%` : ''}</strong></div>
              <div className="progress"><div className="progress-fill blue" style={{ width: `${progress.total > 0 ? Math.min(100, (progress.current / progress.total) * 100) : 4}%`, transition: 'width .3s' }} /></div>
              <div className="small muted">{progress.current} of {progress.total} ideas processed · {Math.ceil(progress.total / 10)} AI batch{Math.ceil(progress.total / 10) === 1 ? '' : 'es'}. Cancel keeps ideas already saved.</div>
            </div>
          )}
          <div className="generator-actions">
            {progress.running ? <button type="button" className="btn btn-danger" onClick={cancel}><Square size={15} />Cancel generation</button> : <button type="button" className="btn btn-primary btn-lg" onClick={start} disabled={!aiReady || prompt.trim().length < 10} title={!aiReady ? 'Configure an AI key first' : ''}><Sparkles size={17} />Generate {count} Business Ideas</button>}
            {generated.length > 0 && !progress.running && <button type="button" className="btn btn-secondary" onClick={() => void generate({ count: Math.min(Number(count), 10), prompt, mode: 'different', referenceId: generated[0].id, label: 'Generating completely different ideas…' })} disabled={!aiReady}><RefreshCw size={15} />Generate Completely Different Ideas</button>}
          </div>
          <InfoNote tone="info"><strong>Cost and limit:</strong> Each batch uses one AI request (100 ideas = 10 requests). Your monthly limit is {aiStatus?.monthlyLimit ?? 500} requests, with {aiStatus?.monthlyUsed ?? 0} used. Generated ideas are cached in the database so reopening them does not call the AI again.</InfoNote>
        </section>
        <aside className="card generator-side">
          <h3><BrainCircuit size={18} />What every idea includes</h3>
          <ul className="check-list">
            {['Specific business concept and target customer', 'Customer problem, solution and unique advantage', 'Revenue model, pricing tiers and finance defaults', 'Startup cost, overhead and profit range', 'Automation and human delegation opportunities', 'Risks, time to launch and time to profit', 'Transparent 0–100 score you can inspect', 'Full business profile, plan and checklist on demand'].map((x) => <li key={x}><CheckCircle2 size={15} />{x}</li>)}
          </ul>
          <div className="side-divider" />
          <h4>What the AI will not do</h4>
          <ul className="plain-list"><li>Guarantee profit or income</li><li>Invent statistics, sources or testimonials</li><li>Give every idea a high score</li><li>Hide assumptions behind confident wording</li></ul>
          <div className="side-divider" />
          <Badge tone="blue"><BrainCircuit size={13} />Real model call on the server</Badge>
          <p className="small muted" style={{ marginTop: 8 }}>No hardcoded fake AI responses. If the provider fails, you get the real error and a retry button.</p>
        </aside>
      </div>

      <div className="section-head"><div><h2>Your AI-generated ideas</h2><p className="muted">{generated.length === 0 ? 'Generated ideas stay here after refresh and appear in the Finder, Dashboard and comparison tool.' : `${generated.length} saved AI-generated ${generated.length === 1 ? 'opportunity' : 'opportunities'}. Newest first.`}</p></div></div>
      {generated.length === 0 ? <EmptyState icon={<Sparkles size={24} />} title="No AI-generated ideas yet" text={aiReady ? 'Choose how many ideas you want, describe your requirements and press Generate.' : 'The curated catalog of 41 opportunity models is still fully available. Configure an AI key to generate new ideas.'} action={<button type="button" className="btn btn-secondary" onClick={() => navigate('/top')}>Browse curated ideas instead</button>} /> : (
        <div className="generated-list">
          {generated.map((idea) => (
            <div key={idea.id} className="generated-item">
              <OpportunityCard idea={idea} compact />
              <div className="generated-item-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void generate({ count: 5, prompt: prompt || `Generate more ideas like ${idea.name}`, mode: 'more', referenceId: idea.id, label: `Generating ideas like “${idea.name}”…` })} disabled={!aiReady || progress.running}><Sparkles size={14} />Generate More Like This</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void generate({ count: 1, prompt: prompt || `Find a fresh alternative to ${idea.name}`, mode: 'regenerate', referenceId: idea.id, replaceId: idea.id, label: 'Regenerating this idea…' })} disabled={!aiReady || progress.running}><RefreshCw size={14} />Regenerate This Idea</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/optimize/${idea.id}`)}><Rocket size={14} />Improve This Business Model</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`/idea/${idea.id}`)}><ArrowUpRight size={14} />Open full profile</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {progress.running && <div className="sticky-progress"><Loader2 size={15} className="spin" /><span>{progress.label}</span><strong>{progress.current}/{progress.total}</strong><button type="button" className="btn btn-danger btn-sm" onClick={cancel}><Ban size={14} />Cancel</button></div>}
    </div>
  );
}
