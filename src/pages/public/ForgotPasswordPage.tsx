import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { useApp } from '../../context/AppContext';

export function ForgotPasswordPage() {
  const { resetAccountPassword, pushToast } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState<'reset' | 'done'>('reset');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setError('Please enter your registered email address.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const res = resetAccountPassword(email, newPassword);
    if (!res.ok) {
      setError(res.error || 'No account found with that email.');
      return;
    }
    setError('');
    pushToast('Password updated', 'You can now sign in with your new saved password.', 'success');
    setStep('done');
  };

  return (
    <div className="min-h-dvh bg-[#080D1A] text-[#F8FAFC]">
      <PublicNavbar />
      <main className="hero-grid-bg flex min-h-[calc(100dvh-65px)] items-center justify-center px-4 py-12">
        <GlassCard glow className="w-full max-w-md p-7 sm:p-8">
          {step === 'reset' ? (
            <>
              <Badge variant="purple">Account Recovery</Badge>
              <h1 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-bold">
                Reset Your Password
              </h1>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Enter your registered email and choose a new password directly.
              </p>

              <form onSubmit={handleReset} className="mt-5 space-y-4">
                {error && (
                  <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 py-2 text-xs text-[#FCA5A5]">
                    {error}
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">Registered Email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 py-2.5 pl-10 pr-4 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">New Password</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 py-2.5 pl-10 pr-4 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">Confirm New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                  />
                </div>
                <Button type="submit" className="w-full">
                  Update Password
                </Button>
              </form>
            </>
          ) : (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#22C55E]/15 text-[#22C55E]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold">
                Password Reset Complete
              </h1>
              <p className="text-sm text-[#94A3B8]">
                Your password has been updated. Sign in to access your dashboard.
              </p>
              <Button className="w-full" onClick={() => navigate('/login')}>
                Return to Login
              </Button>
            </div>
          )}

          <div className="mt-6 border-t border-white/10 pt-4 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </Link>
          </div>
        </GlassCard>
      </main>
    </div>
  );
}
