import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Idea, Weights } from './types';
import { DEFAULT_WEIGHTS } from './lib/scoring';
import { api, ApiError, errorMessage } from './lib/api';
import { AuthScreen } from './components/AuthScreen';

export interface AppPreferences {
  budgetMax: number; budgetMin: number; overheadMax: number; revenueTarget: number; profitTarget: number; hoursMax: number;
  businessTypes: string[]; automationPreference: string; delegationPreference: string; riskTolerance: string; skills: string;
  launchTimeline: string; recurringPriority: string; inventoryPreference: string; locationPreference: string; ownerInvolvement: string;
  scalabilityPriority: string; notes: string; weights: Weights; savedFilters: any; [key: string]: any;
}
export interface AppUser { id: string; email: string; name: string; createdAt?: string }
export interface AiStatus { configured: boolean; model: string; providerHost: string; researchConfigured: boolean; monthlyLimit: number; monthlyUsed: number; setupMessage: string | null }
export interface Toast { id: number; message: string; type: 'success' | 'error' | 'info' }

interface AppContextValue {
  user: AppUser;
  preferences: AppPreferences;
  ideas: Idea[];
  savedIds: string[];
  onboardingComplete: boolean;
  completeOnboarding: (patch: Partial<AppPreferences>) => Promise<void>;
  aiStatus: AiStatus | null;
  theme: 'dark' | 'light';
  toasts: Toast[];
  route: { path: string; parts: string[]; query: URLSearchParams };
  navigate: (to: string) => void;
  toast: (message: string, type?: Toast['type']) => void;
  dismissToast: (id: number) => void;
  refreshIdeas: () => Promise<void>;
  refreshSaved: () => Promise<void>;
  toggleSaved: (ideaId: string) => Promise<boolean>;
  removeSaved: (ideaId: string) => Promise<void>;
  savePreferences: (patch: Partial<AppPreferences>, onboarded?: boolean) => Promise<boolean>;
  setWeights: (weights: Weights) => Promise<boolean>;
  resetWeights: () => Promise<boolean>;
  toggleTheme: () => void;
  refreshAiStatus: () => Promise<void>;
  logout: () => Promise<void>;
  updateIdea: (idea: Idea) => void;
  reloadSession: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const FALLBACK_PREFS: AppPreferences = {
  budgetMax: 1000, budgetMin: 0, overheadMax: 250, revenueTarget: 10000, profitTarget: 5000, hoursMax: 10,
  businessTypes: ['Online', 'Service-based', 'Digital products', 'SaaS', 'Subscription business', 'AI-Powered'],
  automationPreference: 'High', delegationPreference: 'High', riskTolerance: 'Moderate', skills: 'Beginner', launchTimeline: '2 weeks',
  recurringPriority: 'High', inventoryPreference: 'No inventory', locationPreference: 'Remote only', ownerInvolvement: 'Under 10 hours per week after establishment',
  scalabilityPriority: 'High', notes: '', weights: { ...DEFAULT_WEIGHTS }, savedFilters: null,
};

function parseHash(): { path: string; parts: string[]; query: URLSearchParams } {
  const raw = window.location.hash.replace(/^#/, '') || '/dashboard';
  const [pathPart, queryPart = ''] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  const parts = path.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  return { path, parts, query: new URLSearchParams(queryPart) };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [preferences, setPreferences] = useState<AppPreferences>(FALLBACK_PREFS);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [onboardingComplete, setOnboardingComplete] = useState(true);
  const [loadingSession, setLoadingSession] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('cf_theme') === 'light' ? 'light' : 'dark'));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [route, setRoute] = useState(parseHash());
  const toastId = useRef(1);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('cf_theme', theme);
  }, [theme]);

  useEffect(() => {
    const onHash = () => { setRoute(parseHash()); window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); };
    window.addEventListener('hashchange', onHash);
    if (!window.location.hash) window.location.hash = '#/dashboard';
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const toast = useCallback((message: string, type: Toast['type'] = 'success') => {
    const id = toastId.current++;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), type === 'error' ? 6500 : 4000);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  const loadData = useCallback(async () => {
    const [ideaRes, savedRes, statusRes] = await Promise.allSettled([api.get<{ ideas: Idea[]; savedIds: string[] }>('/api/ideas'), api.get<{ ideas: Idea[] }>('/api/saved'), api.get<AiStatus>('/api/ai/status')]);
    if (ideaRes.status === 'fulfilled') { setIdeas(ideaRes.value.ideas); setSavedIds(ideaRes.value.savedIds); }
    if (savedRes.status === 'fulfilled') setSavedIds(savedRes.value.ideas.map((i) => i.id));
    if (statusRes.status === 'fulfilled') setAiStatus(statusRes.value);
  }, []);

  const reloadSession = useCallback(async () => {
    setLoadingSession(true);
    try {
      const res = await api.get<{ user: AppUser; onboarded: boolean; preferences: AppPreferences }>('/api/auth/me');
      setUser(res.user);
      setOnboardingComplete(Boolean(res.onboarded));
      setPreferences({ ...FALLBACK_PREFS, ...res.preferences, weights: { ...DEFAULT_WEIGHTS, ...(res.preferences?.weights ?? {}) } });
      await loadData();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { setUser(null); setIdeas([]); setSavedIds([]); }
    } finally { setLoadingSession(false); }
  }, [loadData]);

  useEffect(() => { void reloadSession(); }, [reloadSession]);

  const refreshIdeas = useCallback(async () => {
    try { const res = await api.get<{ ideas: Idea[]; savedIds: string[] }>('/api/ideas'); setIdeas(res.ideas); setSavedIds(res.savedIds); } catch (err) { toast(errorMessage(err), 'error'); }
  }, [toast]);

  const refreshSaved = useCallback(async () => {
    try { const res = await api.get<{ ideas: Idea[] }>('/api/saved'); setSavedIds(res.ideas.map((i) => i.id)); } catch (err) { toast(errorMessage(err), 'error'); }
  }, [toast]);

  const toggleSaved = useCallback(async (ideaId: string) => {
    const isSavedNow = savedIds.includes(ideaId);
    try {
      if (isSavedNow) { await api.del(`/api/saved/${ideaId}`); setSavedIds((prev) => prev.filter((id) => id !== ideaId)); toast('Removed from saved ideas.'); return false; }
      await api.post('/api/saved', { ideaId }); setSavedIds((prev) => [...new Set([...prev, ideaId])]); toast('Saved to your ideas.'); return true;
    } catch (err) { toast(errorMessage(err), 'error'); return isSavedNow; }
  }, [savedIds, toast]);

  const removeSaved = useCallback(async (ideaId: string) => {
    try { await api.del(`/api/saved/${ideaId}`); setSavedIds((prev) => prev.filter((id) => id !== ideaId)); toast('Removed from saved ideas.'); } catch (err) { toast(errorMessage(err), 'error'); }
  }, [toast]);

  const savePreferences = useCallback(async (patch: Partial<AppPreferences>, onboarded?: boolean): Promise<boolean> => {
    const merged = { ...preferences, ...patch, weights: { ...preferences.weights, ...(patch.weights ?? {}) } };
    try {
      const res = await api.put<{ preferences: AppPreferences; onboarded: boolean }>('/api/preferences', { data: merged, onboarded });
      setPreferences({ ...FALLBACK_PREFS, ...res.preferences, weights: { ...DEFAULT_WEIGHTS, ...(res.preferences.weights ?? {}) } });
      if (typeof onboarded === 'boolean') setOnboardingComplete(res.onboarded);
      return true;
    } catch (err) { toast(errorMessage(err), 'error'); return false; }
  }, [preferences, toast]);

  const completeOnboarding = useCallback(async (patch: Partial<AppPreferences>) => {
    const ok = await savePreferences(patch, true);
    if (ok) setOnboardingComplete(true);
  }, [savePreferences]);

  const setWeights = useCallback(async (weights: Weights): Promise<boolean> => {
    try { await api.put('/api/preferences', { data: { weights } }); setPreferences((prev) => ({ ...prev, weights })); return true; }
    catch (err) { toast(errorMessage(err), 'error'); return false; }
  }, [toast]);
  const resetWeights = useCallback(async () => { const ok = await setWeights({ ...DEFAULT_WEIGHTS }); if (ok) toast('Scoring weights reset to the default 100-point model.'); return ok; }, [setWeights, toast]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);
  const refreshAiStatus = useCallback(async () => { try { setAiStatus(await api.get<AiStatus>('/api/ai/status')); } catch { /* ignore */ } }, []);
  const logout = useCallback(async () => { try { await api.post('/api/auth/logout'); } catch { /* ignore */ } setUser(null); setIdeas([]); setSavedIds([]); window.location.hash = '#/dashboard'; }, []);
  const updateIdea = useCallback((idea: Idea) => setIdeas((prev) => (prev.some((i) => i.id === idea.id) ? prev.map((i) => (i.id === idea.id ? idea : i)) : [...prev, idea])), []);

  const navigate = useCallback((to: string) => {
    const target = to.startsWith('#') ? to : `#${to.startsWith('/') ? to : `/${to}`}`;
    if (window.location.hash === target) setRoute(parseHash()); else window.location.hash = target;
  }, []);

  const value = useMemo<AppContextValue | null>(() => user ? {
    user, preferences, onboardingComplete, completeOnboarding, ideas, savedIds, aiStatus, theme, toasts, route, navigate, toast, dismissToast, refreshIdeas, refreshSaved, toggleSaved, removeSaved, savePreferences, setWeights, resetWeights, toggleTheme, refreshAiStatus, logout, updateIdea, reloadSession,
  } : null, [user, preferences, onboardingComplete, completeOnboarding, ideas, savedIds, aiStatus, theme, toasts, route, navigate, toast, dismissToast, refreshIdeas, refreshSaved, toggleSaved, removeSaved, savePreferences, setWeights, resetWeights, toggleTheme, refreshAiStatus, logout, updateIdea, reloadSession]);

  if (loadingSession) {
    return <div className="boot-screen"><div className="boot-logo"><img src="/icons/icon-192.png?v=2" alt="" width={44} height={44} /><div>CashFlow <span>AI</span></div></div><div className="spinner" /><p>Loading your workspace…</p></div>;
  }
  if (!value) return <AuthScreen onAuthed={reloadSession} />;
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
