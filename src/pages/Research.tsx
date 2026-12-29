import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileSearch, Globe, RefreshCw, Save, Search, TriangleAlert } from 'lucide-react';
import { useApp } from '../state';
import type { BusinessProfile } from '../types';
import { api, errorMessage, ApiError } from '../lib/api';
import { Badge, EmptyState, ErrorBanner, InfoNote, LoadingBlock, PageHeader, Tabs } from '../components/ui';
import { downloadMarkdown, downloadPdf, type ExportDoc } from '../lib/export';

function safeHttpUrl(value: unknown): string {
  try { const u = new URL(String(value ?? '')); return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : ''; } catch { return ''; }
}

export function Research() {
  const { ideas, savedIds, route, toast } = useApp();
  const queryIdea = route.query.get('idea');
  const initial = ideas.find((i) => i.id === queryIdea) || ideas.find((i) => savedIds.includes(i.id)) || ideas[0];
  const [ideaId, setIdeaId] = useState(initial?.id ?? '');
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [liveConfigured, setLiveConfigured] = useState(false);
  const [findings, setFindings] = useState<any[]>([]);
  const [queries, setQueries] = useState<string[]>([]);
  const [ranAt, setRanAt] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState('preliminary');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');
  const [savedNotes, setSavedNotes] = useState('');
  const [noteId, setNoteId] = useState<string | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const idea = ideas.find((i) => i.id === ideaId);

  async function load(id: string) {
    if (!id) return; setLoading(true); setError('');
    try {
      const [prof, res, docs] = await Promise.all([api.get<{ profile: BusinessProfile }>(`/api/ideas/${id}/profile`), api.get(`/api/ideas/${id}/research`), api.get(`/api/documents?ideaId=${id}&type=research_notes`)]);
      setProfile(prof.profile); setLiveConfigured(res.liveConfigured); setFindings(res.findings ?? []); setQueries(res.queries ?? []); setRanAt(res.ranAt); setNote(res.note ?? '');
      const latest = docs.documents?.[0]; setNotes(latest?.content ?? ''); setSavedNotes(latest?.content ?? ''); setNoteId(latest?.id ?? null);
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }
  useEffect(() => { if (ideaId) void load(ideaId); }, [ideaId]);
  useEffect(() => { if (queryIdea && ideas.some((i) => i.id === queryIdea)) setIdeaId(queryIdea); }, [queryIdea, ideas]);

  async function runResearch() {
    setRunning(true); setError('');
    try {
      const res = await api.post(`/api/ideas/${ideaId}/research/run`, {});
      setFindings(res.findings ?? []); setQueries(res.queries ?? []); setRanAt(res.ranAt); setNote(res.note ?? ''); setTab('live');
      toast(`Found ${res.findings?.length ?? 0} web results. Open each source to verify it.`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'RESEARCH_NOT_CONFIGURED') setError(errorMessage(err)); else setError(errorMessage(err));
    } finally { setRunning(false); }
  }
  async function saveNotes() {
    setSavingNotes(true);
    try {
      const previousId = noteId;
      const res = await api.post('/api/documents', { ideaId, type: 'research_notes', title: `${idea?.name ?? 'Business'} — Research notes ${new Date().toLocaleDateString()}`, content: notes });
      setNoteId(res.document?.id ?? null); setSavedNotes(notes);
      if (previousId && previousId !== res.document?.id) await api.del(`/api/documents/${previousId}`).catch(() => undefined);
      toast('Research notes saved to your workspace.');
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setSavingNotes(false); }
  }

  const grouped = useMemo(() => { const map = new Map<string, any[]>(); for (const f of findings) { const k = f.query || f.relevance || 'Results'; if (!map.has(k)) map.set(k, []); map.get(k)!.push(f); } return Array.from(map.entries()); }, [findings]);
  const market = profile?.market; const validation = profile?.validation;

  function exportDoc(): ExportDoc {
    const nl = String.fromCharCode(10);
    const bullet = (arr: string[]) => arr.map((x) => '- ' + x).join(nl);
    const marketText = market ? [
      '**Industry overview:** ' + market.industryOverview,
      '**Demand hypothesis:** ' + market.demand,
      '**Saturation:** ' + market.saturation,
      '**Seasonality:** ' + market.seasonality,
      '**Geography:** ' + market.geography,
      '**Customer needs:**' + nl + bullet(market.customerNeeds),
      '**Buying behavior:** ' + market.buyingBehavior,
      '**Trends to check:**' + nl + bullet(market.trends),
      '**Competitor categories:**' + nl + bullet(market.competitorCategories),
      '**Possible advantages:**' + nl + bullet(market.advantages),
      '**Entry barriers:**' + nl + bullet(market.entryBarriers),
      '**Possible gaps:**' + nl + bullet(market.gaps),
      '**Evidence note:** ' + market.evidenceNote,
    ].join(nl + nl) : 'No profile available.';
    const validationText = validation ? [
      '**Key assumptions**' + nl + bullet(validation.keyAssumptions),
      '**Biggest unknowns**' + nl + bullet(validation.biggestUnknowns),
      '**Next step:** ' + validation.nextStep,
    ].join(nl + nl) : '';
    const liveText = findings.length ? 'Ran: ' + (ranAt ? new Date(ranAt).toLocaleString() : 'unknown') + '. Snippets are search results, not audited data. Open each source to verify.' + nl + nl + findings.map((f, i) => { const url = safeHttpUrl(f.url); return '### ' + (i + 1) + '. ' + f.title + nl + (url ? '- Source: [' + (f.source || url) + '](' + url + ')' : '- Source: ' + (f.source || 'Unavailable')) + nl + '- Query: ' + f.query + nl + '- Snippet: ' + f.snippet; }).join(nl + nl) : '';
    return {
      title: (idea?.name ?? 'Business') + ' — Market Research Brief', subtitle: 'Preliminary planning hypothesis vs. live web search results',
      meta: [{ label: 'Business', value: idea?.name ?? '' }, { label: 'Preliminary validation score', value: validation ? validation.score + '/100 (rule-based)' : '—' }, { label: 'Live results', value: findings.length ? findings.length + ' results, ran ' + (ranAt ? new Date(ranAt).toLocaleString() : '') : 'Not run' }],
      sections: [
        { heading: 'Preliminary planning hypothesis (NOT verified research)', content: marketText },
        ...(validation ? [{ heading: 'Key assumptions and biggest unknowns', content: validationText }] : []),
        ...(findings.length ? [{ heading: 'Live web research results', content: liveText }] : []),
        ...(notes.trim() ? [{ heading: 'My research notes', content: notes }] : []),
      ],
      tables: findings.length ? [{ title: 'Source list', headers: ['Title', 'Source', 'URL', 'Published', 'Research date'], rows: findings.map((f) => [f.title, f.source, safeHttpUrl(f.url) || '—', f.publishedDate || '—', f.researchDate?.slice(0, 10) || '—']) }] : undefined,
      limitations: ['The preliminary market section is a rule-based planning hypothesis created from assumptions. It is NOT verified market research.', 'Live results are search snippets. They can be outdated, incomplete or wrong. Open the original source and check its date, method and relevance.', 'Validate demand with real customer conversations and paid tests before spending significantly.'],
    };
  }
  return (
    <div className="page">
      <PageHeader eyebrow="Market Research" title="Separate hypotheses from evidence" subtitle="The preliminary brief is a planning hypothesis built from assumptions. Live research searches the web and links every source so you can verify it yourself." actions={<><label className="compact-field"><span>Business</span><select value={ideaId} onChange={(e) => setIdeaId(e.target.value)}>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label><button type="button" className="btn btn-secondary" onClick={() => void downloadPdf(exportDoc()).catch((err) => toast(errorMessage(err), 'error'))}><Save size={15} />Export PDF</button><button type="button" className="btn btn-secondary" onClick={() => downloadMarkdown(exportDoc())}>Markdown</button></>} />

      {loading ? <LoadingBlock label="Loading market profile…" /> : error && !profile ? <ErrorBanner message={error} onRetry={() => void load(ideaId)} /> : <>
        <Tabs active={tab} onChange={setTab} tabs={[{ key: 'preliminary', label: 'Preliminary market brief' }, { key: 'live', label: 'Live web research', count: findings.length }, { key: 'notes', label: 'My research notes' }]} />

        {tab === 'preliminary' && <>
          <InfoNote tone="warn"><strong>Preliminary planning hypothesis:</strong> {market?.evidenceNote ?? 'This section is built from planning assumptions, not verified market research.'} Use it to decide what to check, not as proof that customers will buy.</InfoNote>
          {profile && validation && <div className="research-grid">
            <section className="card"><div className="card-head"><div><h3><FileSearch size={17} />Market snapshot</h3><p className="muted small">Rule-based hypothesis for {idea?.name}.</p></div><Badge tone="neutral">Not verified research</Badge></div>
              <div className="research-sections">
                <div><h4>Industry overview</h4><p>{market?.industryOverview}</p></div><div><h4>Demand hypothesis</h4><p>{market?.demand}</p></div><div><h4>Saturation</h4><p>{market?.saturation}</p></div><div><h4>Seasonality</h4><p>{market?.seasonality}</p></div><div><h4>Geography</h4><p>{market?.geography}</p></div><div><h4>Buying behavior</h4><p>{market?.buyingBehavior}</p></div>
                <div><h4>Customer needs to test</h4><ul>{market?.customerNeeds.map((x) => <li key={x}>{x}</li>)}</ul></div><div><h4>Trends to check</h4><ul>{market?.trends.map((x) => <li key={x}>{x}</li>)}</ul></div>
                <div><h4>Competitor categories</h4><ul>{market?.competitorCategories.map((x) => <li key={x}>{x}</li>)}</ul></div><div><h4>Possible advantages</h4><ul>{market?.advantages.map((x) => <li key={x}>{x}</li>)}</ul></div>
                <div><h4>Entry barriers</h4><ul>{market?.entryBarriers.map((x) => <li key={x}>{x}</li>)}</ul></div><div><h4>Possible gaps to test</h4><ul>{market?.gaps.map((x) => <li key={x}>{x}</li>)}</ul></div>
              </div>
            </section>
            <section className="card"><div className="card-head"><div><h3><TriangleAlert size={17} />What you still need to prove</h3><p className="muted small">Preliminary validation score: <strong>{validation.score}/100</strong> (rule-based, not market evidence).</p></div><Badge tone="amber">Preliminary</Badge></div>
              <div className="research-sections"><div><h4>Key assumptions</h4><ul>{validation.keyAssumptions.map((x) => <li key={x}>{x}</li>)}</ul></div><div><h4>Biggest unknowns</h4><ul>{validation.biggestUnknowns.map((x) => <li key={x}>{x}</li>)}</ul></div><div><h4>Recommended low-cost tests</h4>{validation.experiments.map((e) => <div key={e.name} className="experiment-mini"><strong>{e.name} · ${e.budget} · {e.duration}</strong><p className="small muted">{e.method}</p><p className="small"><span className="text-emerald">Pass:</span> {e.success}</p><p className="small"><span className="text-amber">Fail:</span> {e.failure}</p></div>)}</div></div>
              <InfoNote tone="info">{validation.note}</InfoNote>
            </section>
          </div>}
        </>}

        {tab === 'live' && <>
          {!liveConfigured ? <div className="card setup-card"><div className="setup-icon"><Globe size={22} /></div><div><h3>Live web research is not configured</h3><p className="muted">Add <code>TAVILY_API_KEY</code> to the server <code>.env</code> file and restart the app to search the web for trends, customer complaints and competitor pricing. No request is sent while it is missing. The preliminary brief tab still works as a planning hypothesis.</p><button type="button" className="btn btn-secondary" onClick={() => void runResearch()} disabled={running}><Search size={15} />Try live research</button></div></div> : <div className="card live-research-bar"><div><h3><Globe size={18} />Live web research</h3><p className="muted small">{ranAt ? `Last searched ${new Date(ranAt).toLocaleString()}. Queries: ${queries.map((q) => `“${q}”`).join(', ')}` : 'Search trends, customer complaints and competitor pricing for this business.'}</p></div><button type="button" className="btn btn-primary" onClick={() => void runResearch()} disabled={running}>{running ? <span className="spinner spinner-sm" /> : <RefreshCw size={15} />}{running ? 'Searching the web…' : ranAt ? 'Run research again' : 'Run live web research'}</button></div>}
          {error && <ErrorBanner message={error} onRetry={liveConfigured ? () => void runResearch() : undefined} />}
          {findings.length === 0 ? <EmptyState icon={<Search size={24} />} title={ranAt ? 'No results were saved' : 'No live research saved yet'} text={liveConfigured ? 'Run live web research to collect sources. Each result shows its title, source, date and snippet.' : 'Live web search needs TAVILY_API_KEY on the server. You can still export the preliminary brief and run your own interviews.'} /> : grouped.map(([q, items]) => <section key={q} className="card research-group"><div className="card-head"><div><h3>{q}</h3><p className="muted small">{items.length} search results · open each source to verify</p></div><Badge tone="blue">Live search result</Badge></div><div className="finding-list">{items.map((f, i) => { const url = safeHttpUrl(f.url); return <article key={`${f.url}-${i}`} className="finding"><div className="finding-head">{url ? <a href={url} target="_blank" rel="noopener noreferrer" className="finding-title">{f.title || 'Untitled result'} <ExternalLink size={13} /></a> : <span className="finding-title">{f.title || 'Untitled result'}</span>}<Badge tone="neutral">{f.confidence || 'Search result — verify source'}</Badge></div><p className="finding-meta small muted">{f.source || 'Unknown source'}{f.publishedDate ? ` · published ${f.publishedDate}` : ''} · found {f.researchDate ? new Date(f.researchDate).toLocaleDateString() : 'recently'}</p><p className="finding-snippet">{f.snippet}</p>{url && <a href={url} target="_blank" rel="noopener noreferrer" className="small link-out">{url}</a>}</article>; })}</div></section>)}
          <InfoNote tone="warn">{note || 'Search snippets are not audited research. Verify the claim, date and source before relying on it.'}</InfoNote>
        </>}

        {tab === 'notes' && <div className="two-col">
          <section className="card"><div className="card-head"><div><h3>Research notes for {idea?.name}</h3><p className="muted small">Record interview quotes, competitor prices, source links and what you learned. One saved note per business (new saves replace the previous note).</p></div></div><textarea rows={16} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Interview 1 — owner of a 3-chair dental clinic, 12 Feb: missed 6 calls last week…" /><div className="row-gap" style={{ marginTop: 12 }}><button type="button" className="btn btn-primary" onClick={() => void saveNotes()} disabled={savingNotes || !notes.trim() || notes === savedNotes}>{savingNotes ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save research notes</button>{notes !== savedNotes && <span className="small muted">Unsaved changes</span>}{notes === savedNotes && notes && <span className="small muted">Saved</span>}</div></section>
          <section className="card"><div className="card-head"><div><h3>How to verify a market</h3></div></div><ol className="step-list"><li><strong>Talk to 5 target customers.</strong> Ask about the last time the problem happened and what they paid to solve it. Do not pitch.</li><li><strong>Mystery-shop 3–5 competitors.</strong> Record exact price, response time, what is included and what is missing.</li><li><strong>Check every web source.</strong> Open the link. Check the date, the publisher and whether the data is specific to your niche and country.</li><li><strong>Run a small paid test.</strong> One paid pilot or pre-sale proves more than any report.</li><li><strong>Write down disconfirming evidence.</strong> Note facts that argue against the idea, not only facts that support it.</li></ol><InfoNote tone="info">No research method removes risk. The goal is to spend little money while you learn whether customers will pay.</InfoNote></section>
        </div>}
      </>}
    </div>
  );
}
