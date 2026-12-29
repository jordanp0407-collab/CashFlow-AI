import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, FileText, Megaphone, RefreshCw, Save, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../state';
import { api, errorMessage } from '../lib/api';
import { Badge, CopyButton, EmptyState, ErrorBanner, InfoNote, LoadingBlock, Markdown, PageHeader } from '../components/ui';
import { downloadDocx, downloadMarkdown, downloadPdf, downloadText, type ExportDoc } from '../lib/export';

const TYPES: { key: string; label: string; group: string }[] = [
  { key: 'business_names', label: 'Business names', group: 'Brand' }, { key: 'taglines', label: 'Taglines', group: 'Brand' }, { key: 'brand_description', label: 'Brand description', group: 'Brand' }, { key: 'usp', label: 'Unique selling propositions', group: 'Brand' },
  { key: 'website_copy', label: 'Website copy', group: 'Web' }, { key: 'landing_page_copy', label: 'Landing page copy', group: 'Web' },
  { key: 'product_description', label: 'Product description', group: 'Offer' }, { key: 'service_description', label: 'Service description', group: 'Offer' }, { key: 'pricing_packages', label: 'Pricing packages', group: 'Offer' }, { key: 'faq', label: 'Frequently asked questions', group: 'Offer' },
  { key: 'facebook_posts', label: 'Facebook posts', group: 'Social' }, { key: 'instagram_captions', label: 'Instagram captions', group: 'Social' }, { key: 'linkedin_posts', label: 'LinkedIn posts', group: 'Social' }, { key: 'tiktok_scripts', label: 'TikTok video scripts', group: 'Social' }, { key: 'youtube_shorts_scripts', label: 'YouTube Shorts scripts', group: 'Social' },
  { key: 'email_campaign', label: 'Email marketing campaign', group: 'Email' },
  { key: 'cold_outreach', label: 'Cold outreach emails', group: 'Sales' }, { key: 'sales_script', label: 'Sales scripts', group: 'Sales' }, { key: 'follow_up', label: 'Follow-up messages', group: 'Sales' }, { key: 'testimonial_request', label: 'Testimonial request templates', group: 'Sales' }, { key: 'sales_proposal', label: 'Sales proposal', group: 'Sales' }, { key: 'service_agreement', label: 'Service agreement template', group: 'Sales' },
  { key: 'onboarding_email', label: 'Customer onboarding emails', group: 'Retention' }, { key: 'retention_email', label: 'Customer retention emails', group: 'Retention' }, { key: 'referral_program', label: 'Referral program', group: 'Retention' },
  { key: 'promo_campaign', label: 'Promotional campaign', group: 'Campaigns' }, { key: 'ad_copy', label: 'Advertising copy', group: 'Campaigns' },
];
const TONES = ['Professional', 'Friendly', 'Persuasive', 'Premium', 'Direct', 'Educational', 'Conversational'];
const TYPE_GROUPS = Array.from(new Set(TYPES.map((t) => t.group)));

export function Marketing() {
  const { ideas, savedIds, route, toast, navigate } = useApp();
  const paramIdea = route.parts[1] || route.query.get('idea');
  const projectId = route.query.get('project');
  const initial = ideas.find((i) => i.id === paramIdea) || ideas.find((i) => savedIds.includes(i.id)) || ideas[0];
  const [ideaId, setIdeaId] = useState(initial?.id ?? '');
  const [type, setType] = useState('landing_page_copy');
  const [tone, setTone] = useState('Professional');
  const [asset, setAsset] = useState<{ title: string; content: string; type?: string; tone?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [docs, setDocs] = useState<any[]>([]);
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const idea = ideas.find((i) => i.id === ideaId);

  async function loadDocs(id: string) { try { const res = await api.get(`/api/documents?ideaId=${id}&type=marketing`); setDocs(res.documents ?? []); } catch { /* ignore */ } }
  useEffect(() => { if (ideaId) void loadDocs(ideaId); }, [ideaId]);
  useEffect(() => { if (paramIdea && ideas.some((i) => i.id === paramIdea)) setIdeaId(paramIdea); }, [paramIdea, ideas]);

  async function generate() {
    if (!ideaId) return; setLoading(true); setError(''); setPreviewDoc(null);
    try { const res = await api.post('/api/marketing/generate', { ideaId, type, tone, save: false, projectId: projectId || undefined }); setAsset({ title: res.title, content: res.content, type, tone }); toast('Marketing asset generated from the template. Review all claims and placeholders before publishing.', 'info'); }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }
  async function saveToWorkspace() {
    if (!asset) return; setSaving(true); setError('');
    try { const res = await api.post('/api/marketing/generate', { ideaId, type: asset.type ?? type, tone: asset.tone ?? tone, save: true, projectId: projectId || undefined }); setAsset({ title: res.title, content: res.content, type: asset.type ?? type, tone: asset.tone ?? tone }); toast('Saved to workspace documents. Find it in this page and in the project Notes & documents tab.'); await loadDocs(ideaId); }
    catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  }
  async function deleteDoc(docId: string) { try { await api.del(`/api/documents/${docId}`); setDocs((prev) => prev.filter((d) => d.id !== docId)); if (previewDoc?.id === docId) setPreviewDoc(null); toast('Saved document deleted.'); } catch (err) { toast(errorMessage(err), 'error'); } }

  function assetDoc(a: { title: string; content: string }): ExportDoc { return { title: a.title, subtitle: `Marketing & sales asset for ${idea?.name ?? 'your business'} · template-generated, review before publishing`, sections: [{ heading: a.title, content: a.content }], limitations: ['Template-generated from your business data. Not AI. Review every claim, number, testimonial and placeholder before publishing.', 'No results are guaranteed. Replace sample wording with real proof only after you have it.'] }; }
  async function downloadAsset(kind: string) {
    const a = asset ?? previewDoc; if (!a) return;
    try { const d = assetDoc(a); if (kind === 'pdf') await downloadPdf(d); else if (kind === 'docx') await downloadDocx(d); else if (kind === 'md') downloadMarkdown(d); else downloadText(d); toast(`Downloaded ${kind.toUpperCase()}.`); } catch (err) { toast(`Download failed: ${errorMessage(err)}`, 'error'); }
  }
  async function copyCurrent() { const a = asset ?? previewDoc; if (!a) return; try { await navigator.clipboard.writeText(a.content); toast('Copied to clipboard.'); } catch { toast('Could not copy. Select the text and copy manually.', 'error'); } }

  const current = asset ?? previewDoc;
  const previewLabel = previewDoc ? `${previewDoc.title} · saved ${new Date(previewDoc.createdAt).toLocaleDateString()}` : asset?.title;

  return (
    <div className="page">
      <PageHeader eyebrow="Marketing & Sales Generator" title="Copy and campaigns built from your business data" subtitle={`Template-generated assets for ${idea?.name ?? 'your business'}: ${TYPES.length} content types in ${TONES.length} tones. These are not AI-generated. Review every claim and placeholder before publishing.`} actions={<label className="compact-field"><span>Business</span><select value={ideaId} onChange={(e) => { setIdeaId(e.target.value); setAsset(null); setPreviewDoc(null); setError(''); navigate(`/marketing/${e.target.value}${projectId ? `?project=${projectId}` : ''}`); }}>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>} />

      <div className="marketing-layout">
        <section className="card marketing-controls">
          <div className="card-head"><div><h3><Megaphone size={17} />Generate an asset</h3><p className="muted small">Choose a type and tone. Each asset uses the offer, price, tiers and customer details from the profile.</p></div></div>
          <label className="field"><span>Content type</span><select value={type} onChange={(e) => setType(e.target.value)}>{TYPE_GROUPS.map((g) => <optgroup key={g} label={g}>{TYPES.filter((t) => t.group === g).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>)}</select></label>
          <label className="field"><span>Tone</span><select value={tone} onChange={(e) => setTone(e.target.value)}>{TONES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <button type="button" className="btn btn-primary" onClick={() => void generate()} disabled={loading || !ideaId}>{loading ? <span className="spinner spinner-sm" /> : <Sparkles size={15} />}Generate {TYPES.find((t) => t.key === type)?.label.toLowerCase()}</button>
          {error && <ErrorBanner message={error} />}
          <InfoNote tone="info">Output is deterministic and based only on your stored business data. It never invents testimonials or market statistics. Add real proof, links and contact details before publishing.</InfoNote>
          <div className="marketing-type-list">{TYPE_GROUPS.map((g) => <div key={g}><span className="eyebrow">{g}</span><p className="small muted">{TYPES.filter((t) => t.group === g).map((t) => t.label).join(' · ')}</p></div>)}</div>
        </section>

        <section className="card marketing-preview">
          <div className="card-head"><div><h3><FileText size={17} />{current ? current.title : 'Preview'}</h3><p className="muted small">{current ? previewDoc ? previewLabel : `Generated from template · tone: ${asset?.tone ?? tone}` : 'Generate an asset or open a saved one to preview it here.'}</p></div>{current && <Badge tone="amber">Template-generated</Badge>}</div>
          {loading ? <LoadingBlock label="Writing your asset from the template…" /> : current ? <>
            <Markdown content={current.content} />
            <div className="row-gap wrap marketing-actions">
              {!previewDoc && <button type="button" className="btn btn-primary" onClick={() => void saveToWorkspace()} disabled={saving}>{saving ? <span className="spinner spinner-sm" /> : <Save size={15} />}Save to workspace</button>}
              {!previewDoc && <button type="button" className="btn btn-secondary" onClick={() => void generate()}><RefreshCw size={15} />Regenerate</button>}
              <CopyButton text={current.content} label="Copy text" /><button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyCurrent()}><Copy size={14} />Copy</button>
              <details className="export-menu"><summary className="btn btn-secondary btn-sm"><Download size={14} />Download</summary><div className="export-dropdown"><button type="button" onClick={() => void downloadAsset('pdf')}>PDF</button><button type="button" onClick={() => void downloadAsset('docx')}>DOCX</button><button type="button" onClick={() => void downloadAsset('md')}>Markdown</button><button type="button" onClick={() => void downloadAsset('txt')}>Plain text</button></div></details>
            </div>
            {previewDoc && <p className="small muted">Viewing saved document. Press “Generate” to create a new version; press “Save to workspace” to save it.</p>}
          </> : <EmptyState icon={<Megaphone size={24} />} title="No asset selected" text="Choose a content type on the left and generate it. Saved assets for this business appear below." />}
        </section>
      </div>

      <section className="card">
        <div className="card-head"><div><h3>Saved marketing documents for {idea?.name}</h3><p className="muted small">Saved versions stay in your workspace. Open one to preview, copy, download or delete it.</p></div><Badge tone="neutral">{docs.length} saved</Badge></div>
        {docs.length === 0 ? <EmptyState icon={<FileText size={22} />} title="Nothing saved yet" text="Generate an asset, then press “Save to workspace” to keep it here and in your project’s Notes & documents tab." /> : <div className="saved-doc-grid">{docs.map((d: any) => <article key={d.id} className={`saved-doc-card ${previewDoc?.id === d.id ? 'active' : ''}`}><div className="row-gap wrap"><Badge tone="neutral">{d.type.replace('marketing_', '').replace(/_/g, ' ')}</Badge><span className="small muted">{new Date(d.createdAt).toLocaleDateString()}</span></div><strong>{d.title}</strong><p className="small muted">{d.content.replace(/[#*>`-]/g, '').replace(/\s+/g, ' ').slice(0, 130)}…</p><div className="row-gap"><button type="button" className="btn btn-secondary btn-sm" onClick={() => { setPreviewDoc(d); setAsset(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Open preview</button><button type="button" className="icon-btn icon-btn-sm" title="Delete saved document" onClick={() => void deleteDoc(d.id)}><Trash2 size={14} /></button></div></article>)}</div>}
      </section>
    </div>
  );
}
