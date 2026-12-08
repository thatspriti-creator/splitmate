import React, { useState } from 'react';
import {
  ArrowRight,
  MessageSquareText,
  ScanText,
  ShieldCheck,
  Smartphone,
  Split,
  UserCheck,
  Users,
} from 'lucide-react';
import { useSplitMate } from '../context/SplitMateContext';
import type { UserRole } from '../types/models';

export const BrandLogo: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => (
  <div className="flex items-center gap-2.5 shrink-0">
    <div
      className={`${
        size === 'sm' ? 'h-8 w-8 rounded-xl' : 'h-10 w-10 rounded-2xl'
      } flex items-center justify-center bg-gradient-to-br from-indigo-500 via-violet-500 to-emerald-400 shadow-lg shadow-indigo-500/25 border border-white/25`}
      aria-hidden="true"
    >
      <Split className={size === 'sm' ? 'h-4 w-4 text-white' : 'h-5 w-5 text-white'} strokeWidth={2.4} />
    </div>
    <span
      className={`${
        size === 'sm' ? 'text-base' : 'text-xl'
      } font-display font-bold tracking-tight text-white whitespace-nowrap`}
    >
      SplitMate
    </span>
  </div>
);

export const AuthScreen: React.FC = () => {
  const { loginWithEmail, loginAsDemo, registerUser } = useSplitMate();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('aarav@splitmate.in');
  const [password, setPassword] = useState('demo123');
  const [upiId, setUpiId] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      const res = loginWithEmail(email, password);
      if (!res.ok) setError(res.error ?? 'Unable to sign in.');
    } else {
      const res = registerUser({ name, email, password, upiId, role });
      if (!res.ok) setError(res.error ?? 'Unable to create account.');
    }
  };

  return (
    <div className="liquid-canvas min-h-screen w-full flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4 py-2">
        <BrandLogo />
        <p className="text-xs sm:text-sm text-slate-300/90 hidden sm:block">
          INR (₹) · Web &amp; Capacitor Mobile Ready
        </p>
      </header>

      <main className="max-w-6xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left editorial showcase */}
        <section className="lg:col-span-6 space-y-6">
          <div className="space-y-4">
            <p className="text-sm font-medium text-indigo-300">
              Personal Ledger · Shared Trips · Instant UPI
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold text-white leading-[1.15]">
              <span className="whitespace-nowrap">Track Expenses.</span>{' '}
              <span className="whitespace-nowrap">Split Bills.</span>{' '}
              <span className="whitespace-nowrap">Stay Connected.</span>
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Manage everyday personal spends and group trips from one calm liquid-glass workspace.
              Auto-parse Indian bank SMS alerts, chat inside trip groups, and settle net balances in
              one tap over UPI.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="glass-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2.5 text-emerald-300">
                <ScanText className="h-5 w-5 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-white">Smart Bank SMS</h2>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Paste HDFC, SBI, ICICI, or UPI alerts to extract amount, merchant, mode, and category.
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2.5 text-indigo-300">
                <Users className="h-5 w-5 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-white">Simplified Settlements</h2>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Equal, Exact, Percentage, and Shares splits with minimum-transfer UPI deep links.
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2.5 text-amber-300">
                <MessageSquareText className="h-5 w-5 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-white">Live Trip Chat</h2>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Discuss plans and drop quick expense callouts right inside each group timeline.
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2.5 text-rose-300">
                <Smartphone className="h-5 w-5 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-white">Desktop &amp; Android Ready</h2>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Adaptive glass sidebar on desktop and thumb-first bottom bar for mobile &amp; Capacitor APK.
              </p>
            </div>
          </div>
        </section>

        {/* Right glass auth card */}
        <section className="lg:col-span-6">
          <div className="glass-panel rounded-3xl p-6 sm:p-8 max-w-lg mx-auto w-full space-y-6">
            {/* Quick Demo Sign-in */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  Instant Demo Access
                </h2>
                <span className="text-xs text-slate-400">Seeded with ₹ INR data</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => loginAsDemo('group_admin')}
                  className="glass-interactive min-h-[48px] rounded-xl px-4 py-3 text-left flex items-center gap-3 cursor-pointer"
                >
                  <div className="h-9 w-9 rounded-lg bg-indigo-500/25 border border-indigo-400/35 flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5 w-5 text-indigo-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white whitespace-nowrap">
                      Demo Group Admin
                    </div>
                    <div className="text-xs text-slate-300 truncate">
                      Aarav · Manage &amp; Verify
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => loginAsDemo('member')}
                  className="glass-interactive min-h-[48px] rounded-xl px-4 py-3 text-left flex items-center gap-3 cursor-pointer"
                >
                  <div className="h-9 w-9 rounded-lg bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                    <UserCheck className="h-5 w-5 text-emerald-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white whitespace-nowrap">
                      Demo Member
                    </div>
                    <div className="text-xs text-slate-300 truncate">
                      Ananya · Split &amp; Settle
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="border-t border-white/12 pt-5 space-y-5">
              {/* Segmented mode switcher */}
              <div
                className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.06] border border-white/12"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-indigo-500/90 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => {
                    setMode('signup');
                    setEmail('');
                    setPassword('');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-indigo-500/90 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Devika Rao"
                        className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-upi" className="block text-xs font-medium text-slate-300 mb-1.5">
                        UPI ID (Default ₹ INR)
                      </label>
                      <input
                        id="auth-upi"
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="name@okhdfcbank"
                        className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                  />
                </div>

                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-role" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Account Role
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                    >
                      <option value="group_admin" className="bg-slate-900 text-white">
                        Group Admin — Create groups, manage members &amp; verify settlements
                      </option>
                      <option value="member" className="bg-slate-900 text-white">
                        Member — Add expenses, chat, parse bank SMS &amp; settle dues
                      </option>
                    </select>
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500 hover:brightness-110 active:scale-[0.99] transition-all text-sm font-semibold text-white flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 cursor-pointer"
                >
                  <span>{mode === 'login' ? 'Sign In to SplitMate' : 'Create SplitMate Account'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto pt-4 pb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>SplitMate · Personal &amp; Group Finance</span>
        <span>All records saved locally · Ready for Firebase / REST sync</span>
      </footer>
    </div>
  );
};
