import { ArrowRight, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useApp();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080D1A]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Logo />

        <nav className="hidden items-center gap-7 text-sm font-medium text-[#94A3B8] md:flex">
          <a href="#how-it-works" className="transition-colors hover:text-[#F8FAFC]">
            How It Works
          </a>
          <a href="#features" className="transition-colors hover:text-[#F8FAFC]">
            Voice AI &amp; Feedback
          </a>
          <a href="#companies" className="transition-colors hover:text-[#F8FAFC]">
            Companies &amp; Roles
          </a>
          <a href="#coding" className="transition-colors hover:text-[#F8FAFC]">
            Optional Coding
          </a>
          <a href="#faq" className="transition-colors hover:text-[#F8FAFC]">
            FAQ
          </a>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <Button size="sm" onClick={() => navigate('/candidate/practice')}>
              Start Mock Interview
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:bg-white/5"
              >
                Log in
              </Link>
              <Button size="sm" onClick={() => navigate('/signup')}>
                Get Started Free
                <ArrowRight className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          className="rounded-xl border border-white/10 p-2 text-[#94A3B8] hover:text-white md:hidden cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#10182B] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm text-[#94A3B8]">
            <a href="#how-it-works" onClick={() => setMobileOpen(false)} className="py-1.5 hover:text-white">
              How It Works
            </a>
            <a href="#features" onClick={() => setMobileOpen(false)} className="py-1.5 hover:text-white">
              Voice AI &amp; Feedback
            </a>
            <a href="#companies" onClick={() => setMobileOpen(false)} className="py-1.5 hover:text-white">
              Companies &amp; Roles
            </a>
            <div className="mt-2 flex flex-col gap-2 border-t border-white/10 pt-3">
              {user ? (
                <Button onClick={() => navigate('/candidate/practice')}>Start Mock Interview</Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => navigate('/login')}>
                    Log in
                  </Button>
                  <Button onClick={() => navigate('/signup')}>Get Started Free</Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
