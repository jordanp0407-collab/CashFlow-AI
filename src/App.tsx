import { useEffect, useState, type ReactNode } from 'react';
import { Bookmark, BookOpen, Bot, BrainCircuit, CheckSquare, FlaskConical, GitCompareArrows, LayoutDashboard, Lightbulb, ListChecks, LogOut, Megaphone, Menu, Moon, Search, Settings as SettingsIcon, Sun, Target, TrendingUp, Users, Wand2, X } from 'lucide-react';
import { useApp } from './state';
import { Onboarding } from './components/Onboarding';
import { EmptyState } from './components/ui';
import { Dashboard } from './pages/Dashboard';
import { Finder } from './pages/Finder';
import { TopRanked } from './pages/TopRanked';
import { Generator } from './pages/Generator';
import { Compare } from './pages/Compare';
import { Finance } from './pages/Finance';
import { Plans } from './pages/Plans';
import { Projects } from './pages/Projects';
import { Automation } from './pages/Automation';
import { Leverage } from './pages/Leverage';
import { Research } from './pages/Research';
import { Checklist } from './pages/Checklist';
import { Saved } from './pages/Saved';
import { Assistant } from './pages/Assistant';
import { Settings } from './pages/Settings';
import { IdeaProfile } from './pages/IdeaProfile';
import { Optimize } from './pages/Optimize';
import { Marketing } from './pages/Marketing';

interface NavItem { key: string; label: string; short: string; icon: ReactNode; group: string }
const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', short: 'Command center', icon: <LayoutDashboard size={18} />, group: 'Discover' },
  { key: 'finder', label: 'Opportunity Finder', short: 'Finder', icon: <Search size={18} />, group: 'Discover' },
  { key: 'top-ranked', label: 'Top Ranked Opportunities', short: 'Top Ranked', icon: <Target size={18} />, group: 'Discover' },
  { key: 'generator', label: 'AI Idea Generator', short: 'Generator', icon: <Wand2 size={18} />, group: 'Discover' },
  { key: 'compare', label: 'Compare Opportunities', short: 'Compare', icon: <GitCompareArrows size={18} />, group: 'Discover' },
  { key: 'saved', label: 'Saved Ideas', short: 'Saved', icon: <Bookmark size={18} />, group: 'Discover' },
  { key: 'plans', label: 'Business Plan Generator', short: 'Business Plans', icon: <BookOpen size={18} />, group: 'Plan & build' },
  { key: 'finance', label: 'Financial Projections', short: 'Finance', icon: <TrendingUp size={18} />, group: 'Plan & build' },
  { key: 'projects', label: 'My Business Projects', short: 'Projects', icon: <FlaskConical size={18} />, group: 'Plan & build' },
  { key: 'automation', label: 'AI Automation Strategist', short: 'Automation', icon: <BrainCircuit size={18} />, group: 'Plan & build' },
  { key: 'leverage', label: 'Human Leverage Planner', short: 'Leverage', icon: <Users size={18} />, group: 'Plan & build' },
  { key: 'research', label: 'Market Research', short: 'Research', icon: <Lightbulb size={18} />, group: 'Plan & build' },
  { key: 'checklist', label: 'Launch Checklist', short: 'Checklist', icon: <ListChecks size={18} />, group: 'Plan & build' },
  { key: 'marketing', label: 'Marketing & Sales Generator', short: 'Marketing', icon: <Megaphone size={18} />, group: 'Plan & build' },
  { key: 'assistant', label: 'AI Business Assistant', short: 'AI Advisor', icon: <Bot size={18} />, group: 'Ask & decide' },
  { key: 'settings', label: 'Settings', short: 'Settings', icon: <SettingsIcon size={18} />, group: 'Ask & decide' },
];
const GROUPS = ['Discover', 'Plan & build', 'Ask & decide'];
const ALIASES: Record<string, string> = { 'idea': 'finder', 'optimize': 'finder', 'marketing': 'marketing', 'top-ranked': 'top-ranked', 'top': 'top-ranked' };

function pageFor(parts: string[]): ReactNode {
  const key = parts[0] || 'dashboard';
  switch (key) {
    case 'dashboard': return <Dashboard />;
    case 'finder': return <Finder />;
    case 'top-ranked': case 'top': return <TopRanked />;
    case 'generator': return <Generator />;
    case 'compare': return <Compare />;
    case 'finance': return <Finance />;
    case 'plans': return <Plans />;
    case 'projects': return <Projects />;
    case 'automation': return <Automation />;
    case 'leverage': return <Leverage />;
    case 'research': return <Research />;
    case 'checklist': return <Checklist />;
    case 'saved': return <Saved />;
    case 'assistant': return <Assistant />;
    case 'settings': return <Settings />;
    case 'idea': return <IdeaProfile />;
    case 'optimize': return <Optimize />;
    case 'marketing': return <Marketing />;
    default: return null;
  }
}

export default function App() {
  const { user, onboardingComplete, theme, toggleTheme, toasts, dismissToast, route, navigate, logout, savedIds, aiStatus } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const key = route.parts[0] || 'dashboard';
  const activeKey = ALIASES[key] ?? key;
  const page = pageFor(route.parts);
  const navItem = NAV.find((n) => n.key === activeKey);

  useEffect(() => { setSidebarOpen(false); document.getElementById('app-content')?.scrollTo({ top: 0 }); }, [route.path, route.query.toString()]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSidebarOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!onboardingComplete) return <><Onboarding /><Toasts toasts={toasts} dismissToast={dismissToast} /></>;

  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'U';

  return (
    <div className="app-shell">
      <a href="#app-content" className="skip-link">Skip to content</a>
      {sidebarOpen && <button type="button" className="sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <button type="button" className="brand-button" onClick={() => navigate('/dashboard')} aria-label="CashFlow AI home">
            <span className="brand-mark"><img src="/icons/icon-192.png?v=2" alt="" width={36} height={36} /></span>
            <span className="brand-text"><strong>CashFlow <em>AI</em></strong><small>Business Opportunity Engine</small></span>
          </button>
          <button type="button" className="icon-btn sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <nav className="sidebar-nav">
          {GROUPS.map((g) => <div key={g} className="nav-group"><span className="nav-group-label">{g}</span>{NAV.filter((n) => n.group === g).map((n) => <button type="button" key={n.key} className={`nav-item ${activeKey === n.key ? 'active' : ''}`} onClick={() => navigate(n.key === 'dashboard' ? '/dashboard' : `/${n.key}`)} aria-current={activeKey === n.key ? 'page' : undefined}><span className="nav-icon">{n.icon}</span><span>{n.label}</span>{n.key === 'saved' && savedIds.length > 0 && <span className="nav-count">{savedIds.length}</span>}</button>)}</div>)}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="sidebar-ai-status" onClick={() => navigate('/settings')}><span className={`status-dot ${aiStatus?.configured ? 'on' : 'off'}`} /><span><strong>{aiStatus?.configured ? 'AI connected' : 'AI not configured'}</strong><small>{aiStatus?.configured ? `${aiStatus.model} · ${aiStatus.monthlyUsed}/${aiStatus.monthlyLimit} requests` : 'Add a server key in Settings'}</small></span></button>
          <div className="sidebar-user"><span className="avatar">{initials}</span><span className="sidebar-user-text"><strong>{user.name}</strong><small>{user.email}</small></span><button type="button" className="icon-btn icon-btn-sm" title="Log out" onClick={() => void logout()}><LogOut size={15} /></button></div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-btn topbar-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <div className="topbar-title"><span className="small muted">{navItem?.group ?? 'Workspace'}</span><strong>{navItem?.label ?? 'CashFlow AI'}</strong></div>
          </div>
          <div className="topbar-right">
            <button type="button" className="btn btn-secondary btn-sm topbar-new" onClick={() => navigate('/finder')}><Search size={15} /><span>Explore ideas</span></button>
            <button type="button" className="icon-btn" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label="Toggle color theme">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button type="button" className="topbar-user" onClick={() => navigate('/settings')} title="Open settings"><span className="avatar avatar-sm">{initials}</span><span className="topbar-user-name">{user.name}</span></button>
          </div>
        </header>
        <main id="app-content" className="app-content" tabIndex={-1}>
          {page ?? <EmptyState icon={<Search size={24} />} title="Page not found" text={`No page exists at “${route.path}”. Use the navigation to open a workspace section.`} action={<button type="button" className="btn btn-primary" onClick={() => navigate('/dashboard')}><LayoutDashboard size={15} />Back to Dashboard</button>} />}
          <footer className="app-footer"><CheckSquare size={13} /><span>CashFlow AI provides planning models, estimates and educational information. It does not guarantee income, customers or results. Validate demand before you spend.</span></footer>
        </main>
      </div>
      <Toasts toasts={toasts} dismissToast={dismissToast} />
    </div>
  );
}

function Toasts({ toasts, dismissToast }: { toasts: { id: number; message: string; type: string }[]; dismissToast: (id: number) => void }) {
  if (!toasts.length) return null;
  return <div className="toast-stack" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast toast-${t.type}`}><span>{t.message}</span><button type="button" className="toast-close" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification"><X size={14} /></button></div>)}</div>;
}
