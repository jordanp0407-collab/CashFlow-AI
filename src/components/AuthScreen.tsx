import { useState } from 'react';
import { ArrowRight, Check, Copy, KeyRound, Lock, Mail, ShieldCheck, Sparkles, User } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { copyToClipboard } from '../lib/export';

type Mode = 'login' | 'signup' | 'forgot';

export function AuthScreen({ onAuthed }: { onAuthed: () => Promise<void> }) {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shownCode, setShownCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [info, setInfo] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setInfo('');
    try {
      if (mode === 'signup') {
        const res = await api.post('/api/auth/signup', { name, email, password });
        setShownCode(res.recoveryCode);
      } else if (mode === 'login') {
        await api.post('/api/auth/login', { email, password });
        await onAuthed();
      } else {
        const res = await api.post('/api/auth/reset', { email, recoveryCode, newPassword });
        setShownCode(res.recoveryCode);
        setInfo('Password updated. Save your new recovery code, then log in.');
        setMode('login'); setPassword('');
        setEmail(''); setRecoveryCode(''); setNewPassword('');
      }
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  }

  async function demoLogin() {
    setBusy(true); setError('');
    try { await api.post('/api/auth/login', { email: 'demo@cashflow.ai', password: 'demo1234' }); await onAuthed(); }
    catch (err) { setError(errorMessage(err)); setBusy(false); }
  }

  async function copyCode() {
    if (shownCode && await copyToClipboard(shownCode)) { setCopied(true); setTimeout(() => setCopied(false), 2000); }
  }

  if (shownCode) {
    return (
      <div className="auth-page">
        <div className="auth-card auth-code-card">
          <div className="auth-icon"><ShieldCheck size={26} /></div>
          <h1>Save your recovery code</h1>
          <p className="muted">This code is shown once. You need it to reset your password because this app does not send email.</p>
          <div className="recovery-code"><code>{shownCode}</code><button type="button" className="btn btn-secondary btn-sm" onClick={copyCode}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy'}</button></div>
          {info && <div className="alert alert-success">{info}</div>}
          <p className="small muted">Store it in a password manager. If you lose both your password and recovery code, the account cannot be recovered.</p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => { setShownCode(null); void onAuthed(); }}>Continue <ArrowRight size={16} /></button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="brand-mark brand-mark-lg"><span className="brand-dot"><img src="/icons/icon-192.png?v=2" alt="" width={38} height={38} /></span><span>CashFlow <b>AI</b></span></div>
        <div>
          <div className="eyebrow">Business Opportunity Engine</div>
          <h1>Discover. Automate.<br />Scale. <span className="text-emerald">Profit.</span></h1>
          <p>Find realistic, low-overhead business models. Score them with transparent math. Build a financial model, an automation plan and a launch project.</p>
        </div>
        <ul className="auth-points">
          <li><Sparkles size={17} /> 41 curated opportunity models plus real AI idea generation</li>
          <li><ShieldCheck size={17} /> Transparent 100-point scoring. No invented market statistics</li>
          <li><Lock size={17} /> Private account, server-side AI calls and your own persistent workspace</li>
        </ul>
        <div className="auth-note">AI features require a server API key. Without a key, the app clearly says so and the catalog, scoring, financial model, plans, projects and generators stay usable.</div>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <div className="auth-tabs">
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>Log in</button>
            <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); }}>Create account</button>
          </div>
          {mode === 'forgot' && <button type="button" className="link-btn" onClick={() => setMode('login')}>← Back to log in</button>}
          <h2>{mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your workspace' : 'Reset your password'}</h2>
          <p className="muted small">{mode === 'forgot' ? 'Use the recovery code shown when you created your account.' : 'Start with the default discovery profile. Change any preference later.'}</p>
          {info && <div className="alert alert-success">{info}</div>}
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <form onSubmit={submit} className="form-stack">
            {mode === 'signup' && <label className="field"><span>Name</span><div className="input-icon"><User size={16} /><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" required /></div></label>}
            <label className="field"><span>Email</span><div className="input-icon"><Mail size={16} /><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" required /></div></label>
            {mode !== 'forgot' && <label className="field"><span>Password</span><div className="input-icon"><Lock size={16} /><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={8} /></div></label>}
            {mode === 'forgot' && <>
              <label className="field"><span>Recovery code</span><div className="input-icon"><KeyRound size={16} /><input value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} placeholder="CF-XXXX-XXXX-XXXX" autoComplete="off" required /></div></label>
              <label className="field"><span>New password</span><div className="input-icon"><Lock size={16} /><input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" required minLength={8} /></div></label>
            </>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? <span className="spinner spinner-sm" /> : null}{mode === 'login' ? 'Log in' : mode === 'signup' ? 'Create account' : 'Reset password'}</button>
          </form>
          {mode === 'login' && <>
            <div className="auth-divider"><span>or</span></div>
            <button type="button" className="btn btn-secondary btn-block" onClick={demoLogin} disabled={busy}>Explore the demo account</button>
            <p className="small muted center">Demo: demo@cashflow.ai · demo1234</p>
            <button type="button" className="link-btn center-btn" onClick={() => { setMode('forgot'); setError(''); }}>Forgot password?</button>
          </>}
          {mode === 'signup' && <p className="small muted">By creating an account you agree to use the planning estimates as assumptions, not guarantees. You will get a one-time recovery code next.</p>}
        </div>
      </div>
    </div>
  );
}
