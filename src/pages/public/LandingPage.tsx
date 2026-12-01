import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  Code2,
  FileBarChart2,
  Mic,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { Logo } from '../../components/ui/Logo';
import { useApp } from '../../context/AppContext';
import { COMPANY_PRESETS } from '../../data/mockData';

const ANALYTICS_SAMPLE = [
  { session: 'Mock 1', technical: 68, communication: 72 },
  { session: 'Mock 2', technical: 74, communication: 78 },
  { session: 'Mock 3', technical: 80, communication: 83 },
  { session: 'Mock 4', technical: 86, communication: 87 },
  { session: 'Mock 5', technical: 91, communication: 90 },
];

const FAQS = [
  {
    q: 'How do I start a mock interview for a specific company and role?',
    a: 'Sign up or log in, pick your target company (e.g. Google, Amazon, Stripe, Flipkart, or type any custom company), choose your role and difficulty, and launch the interview room immediately.',
  },
  {
    q: 'Does the AI interviewer actually speak out loud?',
    a: 'Yes! Aria uses real-time speech synthesis so you hear every question and dynamic follow-up spoken aloud, along with live captions and a Replay Voice button.',
  },
  {
    q: 'Is live coding required in every mock interview?',
    a: 'No. You choose whether to practice Interview Only (conversational voice/text Q&A) or Interview + Coding Assessment.',
  },
  {
    q: 'What does my post-interview performance report include?',
    a: 'Every completed session generates an 8-category scorecard (Technical, Problem-Solving, Communication, Clarity, Logic, Relevance, Role Fit, Practical Depth), question-by-question feedback, missing concepts, learning recommendations, and PDF export.',
  },
];

export function LandingPage() {
  const { user } = useApp();
  const navigate = useNavigate();
  const [codingPreviewMode, setCodingPreviewMode] = useState<'interview_only' | 'coding' | 'with_coding'>('with_coding');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handlePrimaryCta = () => {
    navigate(user ? '/candidate' : '/signup');
  };

  return (
    <div className="min-h-dvh bg-[#080D1A] text-[#F8FAFC]">
      <PublicNavbar />

      {/* Hero Section */}
      <section className="hero-grid-bg relative overflow-hidden border-b border-white/10 pb-20 pt-16 sm:pt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="space-y-7 lg:col-span-6"
            >
              <Badge variant="purple" className="px-3.5 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" />
                Candidate Mock Interviews • Voice AI • Detailed Reports
              </Badge>

              <h1 className="font-[family-name:var(--font-display)] text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                <span className="gradient-text">Your Next Interview.</span>
                <br />
                <span className="text-[#F8FAFC]">Powered by Intelligence.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#94A3B8] sm:text-lg">
                Pick your target company and role, practice with an audible AI interviewer that asks
                realistic follow-up questions, and get an instant 8-axis performance report.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <Button size="lg" onClick={handlePrimaryCta}>
                  {user ? 'Start Mock Interview' : 'Sign Up & Start Practicing'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
                {!user && (
                  <Button size="lg" variant="outline" onClick={() => navigate('/login')}>
                    Log In to My Profile
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
                <div>
                  <p className="text-2xl font-bold text-[#F8FAFC]">Any Company</p>
                  <p className="text-xs text-[#94A3B8]">Google, Amazon, Custom</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#22D3EE]">Voice AI</p>
                  <p className="text-xs text-[#94A3B8]">Spoken Questions &amp; Captions</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#C4B5FD]">8-Axis PDF</p>
                  <p className="text-xs text-[#94A3B8]">Detailed Score Reports</p>
                </div>
              </div>
            </motion.div>

            {/* Interactive Live Mock Preview */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <GlassCard glow className="overflow-hidden p-5 sm:p-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
                    <span className="text-xs font-semibold text-[#F8FAFC]">
                      Mock Interview • Amazon • Full Stack Engineer
                    </span>
                  </div>
                  <Badge variant="cyan">
                    <Volume2 className="h-3 w-3" />
                    Voice Active
                  </Badge>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="relative flex flex-col items-center justify-center rounded-xl border border-[#8B5CF6]/30 bg-[#080D1A]/80 p-5 text-center">
                    <div className="relative flex h-16 w-16 items-center justify-center">
                      <span className="animate-pulse-ring absolute inset-0 rounded-full border-2 border-[#8B5CF6]" />
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#3B82F6] shadow-lg shadow-purple-500/35">
                        <Bot className="h-7 w-7 text-white" />
                      </div>
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#F8FAFC]">Aria • AI Interviewer</p>
                    <p className="mt-1 text-xs text-[#22D3EE]">Speaking tailored follow-up...</p>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#10182B]/90 p-4">
                    <div className="flex items-center justify-between">
                      <Badge variant="neutral">Your Camera</Badge>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#22C55E]">
                        <Mic className="h-3 w-3" /> Mic Ready
                      </span>
                    </div>
                    <div className="my-4 flex items-center justify-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-700 to-slate-800 text-base font-bold text-[#F8FAFC] ring-1 ring-white/15">
                        YOU
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/5 px-3 py-2 text-[11px] text-[#94A3B8]">
                      Live Captions: &ldquo;To prevent multi-AZ cascading timeouts, I added circuit breakers...&rdquo;
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-white/10 bg-[#080D1A]/70 p-4">
                  <span className="text-xs font-semibold text-[#C4B5FD]">
                    Company-Specific Prompt (Amazon • Ownership &amp; Scale)
                  </span>
                  <p className="mt-2 text-sm text-[#F8FAFC]">
                    &ldquo;Drawing on Amazon&apos;s Dive Deep principle, walk me through a production
                    bottleneck you diagnosed to root cause.&rdquo;
                  </p>
                </div>
              </GlassCard>
            </motion.div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="blue">Simple 4-Step Flow</Badge>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-bold sm:text-4xl">
            How Your Mock Interview Works
          </h2>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01',
              title: 'Create Your Profile',
              desc: 'Sign up with your email—your dashboard starts clean with zero fake metrics.',
              icon: Sparkles,
            },
            {
              step: '02',
              title: 'Choose Role & Company',
              desc: 'Pick Google, Amazon, Stripe, or any custom company + your target engineering or HR role.',
              icon: Building2,
            },
            {
              step: '03',
              title: 'Speak with Voice AI',
              desc: 'Hear questions aloud, answer via mic or text, and respond to dynamic follow-ups.',
              icon: Volume2,
            },
            {
              step: '04',
              title: 'Get Detailed Report',
              desc: 'Review 8 category scores, strengths, missing concepts, and export your PDF scorecard.',
              icon: FileBarChart2,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <GlassCard key={item.step} hover className="p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#22D3EE]">STEP {item.step}</span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#8B5CF6]/15 text-[#C4B5FD]">
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#F8FAFC]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">{item.desc}</p>
              </GlassCard>
            );
          })}
        </div>
      </section>

      {/* Supported Companies & Roles */}
      <section id="companies" className="border-y border-white/10 bg-[#10182B]/45 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="purple">Company-Tailored Prompts</Badge>
            <h2 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-bold sm:text-4xl">
              Practice for Top Tech Companies or Any Custom Employer
            </h2>
            <p className="mt-2 text-sm text-[#94A3B8]">
              Questions automatically adapt to your chosen company&apos;s engineering bar and culture.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {COMPANY_PRESETS.map((comp) => (
              <GlassCard key={comp.id} hover className="p-5">
                <h3 className="text-base font-bold text-[#F8FAFC]">{comp.name}</h3>
                <p className="mt-1 text-xs text-[#22D3EE]">{comp.tagline}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {comp.focusAreas.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-[#94A3B8]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </GlassCard>
            ))}
          </div>
        </div>
      </section>

      {/* Voice AI & Analytics */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-6">
            <Badge variant="cyan">Voice AI + 8-Axis Reports</Badge>
            <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold sm:text-4xl">
              Measurable Growth After Every Session
            </h2>
            <ul className="space-y-3 text-sm text-[#F8FAFC]">
              {[
                'Audible AI interviewer voice with adjustable playback speed & replay',
                'Live captions + speech-to-text dictation or typed response mode',
                '8 scored dimensions: Technical, Problem-Solving, Communication, Clarity, Logic, Relevance, Role Fit & Practicality',
                'Personalized learning recommendations & PDF export',
              ].map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <GlassCard className="p-5 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Sample Score Progression</h3>
                <p className="text-xs text-[#94A3B8]">How mock interview practice improves readiness over 5 sessions</p>
              </div>
              <Badge variant="success">+23 pts</Badge>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={ANALYTICS_SAMPLE}>
                  <defs>
                    <linearGradient id="gradTech" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradComm" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="session" stroke="#94A3B8" fontSize={11} />
                  <YAxis domain={[50, 100]} stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#10182B',
                      borderColor: 'rgba(139,92,246,0.3)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="technical" name="Technical" stroke="#8B5CF6" fill="url(#gradTech)" strokeWidth={2} />
                  <Area type="monotone" dataKey="communication" name="Communication" stroke="#22D3EE" fill="url(#gradComm)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </div>
      </section>

      {/* Three Streamlined Training Modes */}
      <section id="coding" className="border-y border-white/10 bg-[#10182B]/45 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-3">
              <Badge variant="cyan">3 Focused Assessment Modes</Badge>
              <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold sm:text-4xl">
                Pick Exactly How You Want to Train
              </h2>
              <p className="text-sm text-[#94A3B8]">
                Zero clutter — switch seamlessly between Mock Interview, Coding, or Interview with Coding.
              </p>
            </div>
            <div className="inline-flex flex-wrap rounded-xl border border-white/10 bg-[#080D1A] p-1">
              <button
                type="button"
                onClick={() => setCodingPreviewMode('interview_only')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  codingPreviewMode === 'interview_only' ? 'bg-[#8B5CF6] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Mock Interview
              </button>
              <button
                type="button"
                onClick={() => setCodingPreviewMode('coding')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  codingPreviewMode === 'coding' ? 'bg-[#22D3EE] text-[#080D1A]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Coding
              </button>
              <button
                type="button"
                onClick={() => setCodingPreviewMode('with_coding')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  codingPreviewMode === 'with_coding' ? 'bg-[#3B82F6] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Interview with Coding
              </button>
            </div>
          </div>

          <GlassCard glow className="mt-8 p-6">
            {codingPreviewMode === 'interview_only' ? (
              <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-base font-bold text-white">
                    <Mic className="h-5 w-5 text-[#C4B5FD]" />
                    Mock Interview (Voice AI)
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Company PYQ-tailored voice interviews with non-repeating technical, system, and behavioral questions.
                  </p>
                </div>
                <Button size="sm" onClick={handlePrimaryCta}>
                  Start Mock Interview
                </Button>
              </div>
            ) : codingPreviewMode === 'coding' ? (
              <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-base font-bold text-white">
                    <Code2 className="h-5 w-5 text-[#22D3EE]" />
                    Coding Arena (Python, JS, Java, C++, C)
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    24+ unique problems per topic, real output verification across 15 tests, edit &amp; resubmit on errors, and LeetCode Acceptance Rate.
                  </p>
                </div>
                <Button size="sm" onClick={handlePrimaryCta}>
                  Open Coding Arena
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-base font-bold text-white">
                    <Sparkles className="h-5 w-5 text-[#22C55E]" />
                    Interview with Coding
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Mock interview round followed immediately by live proctored coding and a unified 8-axis report.
                  </p>
                </div>
                <Button size="sm" onClick={handlePrimaryCta}>
                  Start Interview with Coding
                </Button>
              </div>
            )}
          </GlassCard>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-20 sm:px-6">
        <div className="text-center">
          <Badge variant="blue">FAQ</Badge>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-bold">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="mt-10 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <GlassCard key={item.q} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left font-semibold text-[#F8FAFC] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#94A3B8] transition-transform ${
                      isOpen ? 'rotate-180 text-[#22D3EE]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-white/10 px-6 py-4 text-sm leading-relaxed text-[#94A3B8]">
                    {item.a}
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#080D1A] py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <Logo />
            <p className="mt-2 max-w-sm text-xs text-[#94A3B8]">
              AI-powered candidate mock interviews &amp; detailed performance reports.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-[#94A3B8]">
            <Link to="/login" className="hover:text-white">Log In</Link>
            <Link to="/signup" className="hover:text-white">Sign Up</Link>
          </div>
          <p className="text-xs text-[#94A3B8]">© 2026 InterviewIQ. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
