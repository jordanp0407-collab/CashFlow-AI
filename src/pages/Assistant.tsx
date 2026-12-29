import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, MessageSquarePlus, Save, Send, Sparkles, Square, Trash2, User } from 'lucide-react';
import { useApp } from '../state';
import type { ChatMessage, Conversation } from '../types';
import { api, errorMessage, ApiError } from '../lib/api';
import { AiSetupNotice, Badge, ConfirmDialog, CopyButton, EmptyState, ErrorBanner, LoadingBlock, Markdown, PageHeader } from '../components/ui';

const STARTERS = ['What should I validate first for this business?', 'How do I get my first three paying customers?', 'Review my pricing, costs and profit margin.', 'What can I automate first, and what must stay human?', 'Write a 7-day launch plan with daily tasks.', 'What are the biggest risks in this model?'];

export function Assistant() {
  const { ideas, aiStatus, refreshAiStatus, route, toast } = useApp();
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [contextIdeaId, setContextIdeaId] = useState<string>(route.query.get('idea') || '');
  const [input, setInput] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingConv, setLoadingConv] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<any>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const configured = Boolean(aiStatus?.configured);
  const activeIdea = ideas.find((i) => i.id === contextIdeaId);

  useEffect(() => {
    api.get('/api/conversations').then((res) => {
      setConversations(res.conversations); setLoadingList(false);
      if (route.query.get('idea')) setContextIdeaId(route.query.get('idea')!);
    }).catch((err) => { toast(errorMessage(err), 'error'); setLoadingList(false); });
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, sending]);
  useEffect(() => { if (route.query.get('idea')) setContextIdeaId(route.query.get('idea')!); }, [route.query.toString()]);

  async function openConversation(id: string) {
    if (sending) return;
    setActiveId(id); setLoadingConv(true); setError('');
    try { const res = await api.get(`/api/conversations/${id}`); setMessages(res.messages ?? []); if (res.conversation.contextIdeaId) setContextIdeaId(res.conversation.contextIdeaId); }
    catch (err) { setError(errorMessage(err)); } finally { setLoadingConv(false); }
  }
  function newConversation() {
    if (sending) return;
    setActiveId(null); setMessages([]); setError(''); setInput(''); textareaRef.current?.focus();
  }
  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || sending) return;
    if (!configured) { setError('AI is not configured. Add GEMINI_API_KEY to the server .env file and restart the app.'); return; }
    setError(''); setInput(''); setSending(true);
    const controller = new AbortController(); abortRef.current = controller;
    const tempUser: ChatMessage = { id: `temp-${Date.now()}`, conversationId: activeId ?? '', role: 'user', content, createdAt: new Date().toISOString() };
    setMessages((prev) => [...prev, tempUser]);
    try {
      let convId = activeId;
      if (!convId) {
        const created = await api.post('/api/conversations', { contextIdeaId: contextIdeaId || null, title: 'New conversation' }, { signal: controller.signal });
        convId = created.conversation.id; setActiveId(convId);
        setConversations((prev) => [created.conversation, ...prev]);
      }
      const res = await api.post(`/api/conversations/${convId}/messages`, { content, contextIdeaId: contextIdeaId || null }, { signal: controller.signal });
      setMessages((prev) => [...prev.filter((m) => m.id !== tempUser.id), res.userMessage, res.assistantMessage]);
      setConversations((prev) => { const others = prev.filter((c) => c.id !== convId); return [{ ...res.conversation, preview: res.assistantMessage.content.replace(/\s+/g, ' ').slice(0, 120), messageCount: messages.length + 2 }, ...others]; });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUser.id));
      setInput((cur) => cur || content);
      if (err instanceof ApiError && err.code === 'AI_CANCELLED') toast('Reply cancelled. Your message was not saved.', 'info'); else setError(errorMessage(err));
    } finally { setSending(false); abortRef.current = null; void refreshAiStatus(); }
  }
  function stop() { abortRef.current?.abort(); }
  async function deleteConversation() {
    if (!deleting) return; setDeleteBusy(true);
    try { await api.del(`/api/conversations/${deleting.id}`); setConversations((prev) => prev.filter((c) => c.id !== deleting.id)); if (activeId === deleting.id) { setActiveId(null); setMessages([]); } setDeleting(null); toast('Conversation deleted.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setDeleteBusy(false); }
  }
  async function saveReply(msg: ChatMessage) {
    try {
      const docTitle = /^##\s+Document:\s*(.+)$/im.exec(msg.content)?.[1]?.trim();
      const firstLine = msg.content.split('\n').map((l) => l.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim()).find(Boolean) ?? 'Advisor reply';
      const title = (docTitle || firstLine).slice(0, 90);
      await api.post('/api/documents', { ideaId: contextIdeaId || null, type: 'advisor_document', title, content: msg.content });
      toast('Saved the advisor reply to your workspace documents.');
    } catch (err) { toast(errorMessage(err), 'error'); }
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }

  const activeConv = useMemo(() => conversations.find((c) => c.id === activeId), [conversations, activeId]);
  const usage = aiStatus ? `${aiStatus.monthlyUsed}/${aiStatus.monthlyLimit} AI requests used this month` : '';

  return (
    <div className="page assistant-page">
      <PageHeader eyebrow="AI Business Assistant" title="Ask an advisor that knows your numbers" subtitle="Chat about your ideas, projects, projections and plans. The advisor sees only your saved data and labels assumptions clearly. It never invents market statistics." actions={<label className="compact-field"><span>Business context</span><select value={contextIdeaId} onChange={(e) => setContextIdeaId(e.target.value)}><option value="">All my businesses</option>{ideas.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>} />

      {!configured && <AiSetupNotice />}
      {/* demo when AI is not configured: show demo-style read-only chat? */}
      {configured && aiStatus && <div className="assistant-usage small muted"><Badge tone={aiStatus.monthlyUsed >= aiStatus.monthlyLimit ? 'red' : 'neutral'}>{usage}</Badge><span>Model: {aiStatus.model} · provider {aiStatus.providerHost} · replies are saved to your conversation history</span></div>}
      {error && <ErrorBanner message={error} />}

      <div className="assistant-layout">
        <aside className="card assistant-sidebar">
          <button type="button" className="btn btn-primary" onClick={newConversation} disabled={sending}><MessageSquarePlus size={16} />New conversation</button>
          <div className="assistant-conv-list">
            {loadingList ? <LoadingBlock label="Loading chats…" /> : conversations.length === 0 ? <p className="muted small">No conversations yet. Ask your first question to start one.</p> : conversations.map((c) => <div key={c.id} className={`conv-item ${activeId === c.id ? 'active' : ''}`}><button type="button" className="conv-open" onClick={() => void openConversation(c.id)} disabled={sending}><strong>{c.title}</strong><span className="small muted">{c.messageCount} messages · {new Date(c.updatedAt).toLocaleDateString()}</span>{c.preview && <span className="conv-preview small muted">{c.preview}</span>}</button><button type="button" className="icon-btn icon-btn-sm" title="Delete conversation" onClick={() => setDeleting(c)} disabled={sending}><Trash2 size={14} /></button></div>)}</div>
        </aside>

        <section className="card assistant-chat">
          <div className="assistant-chat-head"><div><h3>{activeConv?.title ?? (messages.length ? 'New conversation' : 'Start a conversation')}</h3><p className="muted small">{activeIdea ? <>Context: <strong>{activeIdea.name}</strong> — the advisor can see its profile, saved data, projects and plans.</> : 'No single business selected. The advisor can see your saved businesses, projects and plans as a summary.'}</p></div>{activeConv && <button type="button" className="icon-btn" title="Delete conversation" onClick={() => setDeleting(activeConv)}><Trash2 size={16} /></button>}</div>

          <div className="assistant-messages">
            {loadingConv ? <LoadingBlock label="Loading conversation…" /> : messages.length === 0 ? <div className="assistant-empty"><div className="assistant-empty-icon"><Bot size={28} /></div><h3>What do you want to work through?</h3><p className="muted">Ask about pricing, first customers, validation, automation, delegation, risks or your financial model. The advisor uses your saved data and marks estimates as assumptions.</p><div className="starter-list">{STARTERS.map((s) => <button type="button" key={s} className="starter-chip" onClick={() => { setInput(s); textareaRef.current?.focus(); }} disabled={!configured}><Sparkles size={14} />{s}</button>)}</div>{!configured && <p className="small muted">Starter prompts become active when AI is configured. You can still browse past conversations.</p>}</div> : <div className="message-list">{messages.map((m) => <div key={m.id} className={`message ${m.role}`}><div className="message-avatar">{m.role === 'user' ? <User size={16} /> : <Bot size={16} />}</div><div className="message-bubble"><div className="message-meta">{m.role === 'user' ? 'You' : 'CashFlow AI Advisor'} · {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>{m.role === 'assistant' ? <Markdown content={m.content} /> : <p>{m.content}</p>}{m.role === 'assistant' && <div className="message-actions no-print"><CopyButton text={m.content} label="Copy" /><button type="button" className="btn btn-ghost btn-sm" onClick={() => void saveReply(m)}><Save size={13} />Save as document</button></div>}</div></div>)}{sending && <div className="message assistant"><div className="message-avatar"><Bot size={16} /></div><div className="message-bubble"><div className="message-meta">CashFlow AI Advisor</div><div className="typing"><span /><span /><span /></div><p className="small muted">Thinking with your saved data…</p></div></div>}<div ref={endRef} /></div>}
          </div>

          <div className="assistant-composer">
            <textarea ref={textareaRef} rows={2} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown} placeholder={configured ? 'Ask about pricing, customers, automation, cash flow… (Enter to send, Shift+Enter for a new line)' : 'AI is not configured. Add GEMINI_API_KEY on the server to chat.'} disabled={sending || !configured} maxLength={8000} aria-label="Message the AI advisor" />
            {sending ? <button type="button" className="btn btn-danger" onClick={stop}><Square size={15} />Stop</button> : <button type="button" className="btn btn-primary" onClick={() => void send()} disabled={!configured || !input.trim()}><Send size={15} />Send</button>}
          </div>
          <p className="small muted assistant-disclaimer">AI replies can be wrong. The advisor does not replace legal, tax or accounting advice and does not guarantee results. Save useful replies as documents before deleting a conversation.</p>
        </section>
      </div>
      {deleting && <ConfirmDialog title="Delete this conversation?" message={<span>Delete <strong>{deleting.title}</strong> and all its messages? Saved documents are not deleted. This cannot be undone.</span>} confirmLabel="Delete conversation" onConfirm={() => void deleteConversation()} onClose={() => setDeleting(null)} busy={deleteBusy} />}
    </div>
  );
}
