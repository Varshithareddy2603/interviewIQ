import React, { useState } from 'react';
import { ArrowRight, Lock, Mail, User } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { useApp } from '../../context/AppContext';

export function SignupPage() {
  const { signup, verifyEmail, pushToast } = useApp();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@') || password.length < 6) {
      setError('Please provide your name, a valid email, and a password of 6+ characters.');
      return;
    }
    const res = signup({ name: name.trim(), email: email.trim(), password, rememberMe });
    if (!res.ok) {
      setError(res.error || 'Account could not be created.');
      return;
    }
    setError('');
    verifyEmail();
    pushToast('Account Created', `Welcome to InterviewIQ, ${name.trim()}!`, 'success');
    navigate('/candidate/practice');
  };

  return (
    <div className="min-h-dvh bg-[#080D1A] text-[#F8FAFC]">
      <PublicNavbar />
      <main className="hero-grid-bg flex min-h-[calc(100dvh-65px)] items-center justify-center px-4 py-12">
        <GlassCard glow className="w-full max-w-md p-7 sm:p-8">
          <div className="text-center">
            <Badge variant="cyan">Candidate Sign Up</Badge>
            <h1 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-bold">
              Create Your Profile
            </h1>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Sign up to practice AI mock interviews tailored to your role, experience &amp; company.
            </p>
          </div>

          <form onSubmit={handleCreateAccount} className="mt-6 space-y-4">
            {error && (
              <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Full Name</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 py-2.5 pl-10 pr-4 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Email Address</label>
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
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 py-2.5 pl-10 pr-4 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded accent-[#22D3EE]"
              />
              <span>Remember me (save login &amp; keep signed in across refreshes)</span>
            </label>

            <Button type="submit" className="w-full">
              Create Account
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[#94A3B8]">
            <span className="h-px flex-1 bg-white/10" />
            <span>or</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              const res = signup({
                name: name.trim() || 'Candidate User',
                email: email.trim() || 'candidate.google@example.com',
                password: password.length >= 6 ? password : `google-${Date.now()}`,
                rememberMe,
              });
              if (!res.ok) {
                setError(res.error || 'Account already exists — please Log in.');
                return;
              }
              verifyEmail();
              navigate('/candidate');
            }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            Sign up with Google
          </Button>

          <p className="mt-6 text-center text-xs text-[#94A3B8]">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#22D3EE] hover:underline">
              Log in
            </Link>
          </p>
        </GlassCard>
      </main>
    </div>
  );
}
