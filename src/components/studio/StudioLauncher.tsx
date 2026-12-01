import { motion } from 'framer-motion';
import {
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Globe,
  Layers,
  Mic,
  Play,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import {
  CODING_TOPIC_PRESETS,
  COMPANY_PRESETS,
  EXPERIENCE_LEVELS,
  ROLE_PRESETS,
} from '../../data/mockData';
import type {
  CodingDifficulty,
  CodingLanguage,
  DifficultyLevel,
  ExperienceLevel,
  InterviewType,
  ParsedResumeData,
} from '../../types';
import {
  type CompanyIntel,
  fetchCompanyWebProfile,
  getCompanyIntelSync,
} from '../../utils/aiSimulator';
import { analyzeResumeText, parseResumeFile } from '../../utils/resumeParser';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { GlassCard } from '../ui/GlassCard';
import {
  fetchLlmInterviewQuestions,
  getLlmStatus,
  uploadAndExtractResumeForAi,
} from '../../utils/llmQuestionClient';

export type StudioMode = 'mock_interview' | 'coding' | 'interview_plus_coding';

const STUDIO_MODES: {
  id: StudioMode;
  title: string;
  tag: string;
  description: string;
  highlights: string[];
  icon: typeof Mic;
  accentBorder: string;
  accentBg: string;
  accentText: string;
}[] = [
  {
    id: 'mock_interview',
    title: 'Mock Interview',
    tag: 'Voice AI Q&A',
    description:
      'Practice company-tailored technical and behavioral interviews with adaptive voice follow-ups and instant 8-axis scoring.',
    highlights: ['Fresh company PYQ questions', 'Adaptive follow-ups', 'Detailed PDF report'],
    icon: Mic,
    accentBorder: 'border-[#8B5CF6]',
    accentBg: 'from-[#8B5CF6]/20 via-[#8B5CF6]/5 to-transparent',
    accentText: 'text-[#C4B5FD]',
  },
  {
    id: 'coding',
    title: 'Coding',
    tag: '15-Test IDE',
    description:
      'Standalone coding challenge tailored to your target company and topic — real execution validation and LeetCode Acceptance Rate.',
    highlights: ['24+ problems per topic', 'Edit & resubmit on errors', 'Acceptance rate & Beats%'],
    icon: Code2,
    accentBorder: 'border-[#22D3EE]',
    accentBg: 'from-[#22D3EE]/20 via-[#3B82F6]/10 to-transparent',
    accentText: 'text-[#22D3EE]',
  },
  {
    id: 'interview_plus_coding',
    title: 'Interview with Coding',
    tag: 'Complete Round',
    description:
      'Full technical round: live AI voice interview followed immediately by a proctored coding challenge and combined scorecard.',
    highlights: ['Mock Q&A + Live Coding', 'Company PYQ expectations', 'Unified final report'],
    icon: Sparkles,
    accentBorder: 'border-[#22C55E]',
    accentBg: 'from-[#22C55E]/20 via-[#22D3EE]/5 to-transparent',
    accentText: 'text-[#86EFAC]',
  },
];

const QUICK_COMPANIES = ['Google', 'Amazon', 'Zoho', 'Flipkart', 'Stripe', 'Microsoft', 'TCS', 'Infosys'];
const DURATIONS: Array<15 | 30 | 45 | 60> = [15, 30, 45, 60];
const QUICK_SKILLS = [
  'Python',
  'JavaScript',
  'React',
  'TypeScript',
  'Java',
  'SQL',
  'FastAPI',
  'System Design',
  'DSA',
  'AWS',
];
const DIFFICULTY_OPTIONS: {
  id: CodingDifficulty;
  label: string;
  avgAcc: string;
  hint: string;
}[] = [
  { id: 'Easy', label: 'Easy', avgAcc: '~64% Acc', hint: 'Fundamentals (8+ problems)' },
  { id: 'Medium', label: 'Medium', avgAcc: '~46% Acc', hint: 'Interview standard (8+ problems)' },
  { id: 'Hard', label: 'Hard', avgAcc: '~28% Acc', hint: 'Advanced DSA • DP/Graphs/Trees' },
];
const LANGUAGES: { id: CodingLanguage; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'java', label: 'Java' },
  { id: 'cpp', label: 'C++' },
  { id: 'c', label: 'C' },
];

export function StudioLauncher({
  initialMode = 'mock_interview',
}: {
  initialMode?: StudioMode;
}) {
  const {
    candidateProfile,
    usedInterviewQuestions,
    updateCandidateProfile,
    createPracticeInterview,
    updateInterview,
    pushToast,
  } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const paramCompany = searchParams.get('company');
  const paramTopic = searchParams.get('topic');
  const paramLevel = searchParams.get('level') as CodingDifficulty | null;
  const paramLang = searchParams.get('lang') as CodingLanguage | null;

  const [mode, setMode] = useState<StudioMode>(initialMode);
  const [launching, setLaunching] = useState(false);

  // Optional Resume Context (used for Interview with Coding when attached)
  const [resumeFileName, setResumeFileName] = useState(() => candidateProfile.resumeFileName || '');
  const [resumeText, setResumeText] = useState(() => candidateProfile.resumeText || '');
  const [resumeParsed, setResumeParsed] = useState<ParsedResumeData>(() =>
    candidateProfile.resumeParsed ||
    (candidateProfile.resumeText
      ? analyzeResumeText(candidateProfile.resumeText)
      : { skills: [], projects: [], experienceItems: [], education: [], highlights: [] })
  );
  const [resumeParsing, setResumeParsing] = useState(false);

  // Interview & Shared Config
  const [companyText, setCompanyText] = useState(() => paramCompany || 'Google');
  const [fetchedIntel, setFetchedIntel] = useState<CompanyIntel | null>(null);
  const [fetchingCompany, setFetchingCompany] = useState(false);

  const [interviewType, setInterviewType] = useState<InterviewType>('Full Stack Developer');
  const [roleTitle, setRoleTitle] = useState('Full Stack Developer');
  const [skillsText, setSkillsText] = useState('React, TypeScript, Python, SQL, System Design');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Mid-Level (2-5 yrs)');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Intermediate');
  const [durationMinutes, setDurationMinutes] = useState<15 | 30 | 45 | 60>(30);

  // Coding Config
  const [topicText, setTopicText] = useState(() => paramTopic || 'Sliding Window & Rate Limiting');
  const [codingDifficulty, setCodingDifficulty] = useState<CodingDifficulty>(() =>
    paramLevel === 'Easy' || paramLevel === 'Medium' || paramLevel === 'Hard' ? paramLevel : 'Medium'
  );
  const [language, setLanguage] = useState<CodingLanguage>(() =>
    paramLang && ['python', 'javascript', 'java', 'cpp', 'c'].includes(paramLang) ? paramLang : 'python'
  );

  const effectiveCompany = companyText.trim() || 'General Tech';
  const companyIntel =
    fetchedIntel && fetchedIntel.company.toLowerCase() === effectiveCompany.toLowerCase()
      ? fetchedIntel
      : getCompanyIntelSync(effectiveCompany);
  const effectiveTopic = topicText.trim() || companyIntel.codingPreference || 'Arrays & Hashing';

  useEffect(() => {
    const target = companyText.trim();
    if (!target) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      setFetchingCompany(true);
      void fetchCompanyWebProfile(target).then((res) => {
        if (!cancelled) {
          setFetchedIntel(res);
          setFetchingCompany(false);
        }
      });
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [companyText, mode]);

  const handleSelectRole = (preset: (typeof ROLE_PRESETS)[number]) => {
    setInterviewType(preset.type);
    setRoleTitle(preset.label);
    setSkillsText(preset.defaultSkills.join(', '));
  };

  const handleSelectExperience = (lvl: (typeof EXPERIENCE_LEVELS)[number]) => {
    setExperienceLevel(lvl.id);
    setDifficulty(lvl.defaultDifficulty);
    setCodingDifficulty(
      lvl.defaultDifficulty === 'Beginner'
        ? 'Easy'
        : lvl.defaultDifficulty === 'Expert'
        ? 'Hard'
        : 'Medium'
    );
  };

  const toggleSkillToken = (skill: string) => {
    const current = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((s) => s.toLowerCase() === skill.toLowerCase());
    const next = exists
      ? current.filter((s) => s.toLowerCase() !== skill.toLowerCase())
      : [...current, skill];
    setSkillsText(next.join(', '));
  };

  const handleStudioResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setResumeParsing(true);
    try {
      const result = await parseResumeFile(file);
      const aiRes = await uploadAndExtractResumeForAi(file, result.text);
      const finalText = aiRes.text || result.text;
      const finalParsed =
        aiRes.structured &&
        (aiRes.structured.skills.length > 0 ||
          aiRes.structured.projects.length > 0 ||
          aiRes.structured.experienceItems.length > 0)
          ? aiRes.structured
          : finalText
          ? analyzeResumeText(finalText)
          : result.parsed;
      const finalWarning =
        finalText.trim().length >= 30
          ? ''
          : result.isPdf
          ? aiRes.error ||
            'PDF resumes require GEMINI_API_KEY (or OPENAI_API_KEY) in .env to read natively.'
          : result.warning || 'Could not extract readable text from this file.';

      setResumeFileName(file.name);
      setResumeText(finalText);
      setResumeParsed(finalParsed);

      const mergedSkills = Array.from(new Set([...candidateProfile.skills, ...finalParsed.skills]));
      updateCandidateProfile({
        resumeFileName: file.name,
        resumeUploadedAt: new Date().toISOString().slice(0, 10),
        resumeText: finalText,
        resumeParsed: finalParsed,
        skills: mergedSkills,
      });

      if (finalWarning && finalText.trim().length < 30) {
        pushToast('Resume needs API key or text', finalWarning, 'warning');
      } else {
        pushToast(
          'Resume attached cleanly',
          `Detected ${finalParsed.skills.length} skills, ${finalParsed.projects.length} projects from ${file.name}.`,
          'success'
        );
      }
    } finally {
      setResumeParsing(false);
    }
  };

  const handleLaunch = async () => {
    if (!companyText.trim()) {
      pushToast('Company required', 'Enter a target company name or pick a preset.', 'warning');
      return;
    }

    setLaunching(true);
    try {
      const latestIntel = await fetchCompanyWebProfile(effectiveCompany);
      setFetchedIntel(latestIntel);

      if (mode === 'coding') {
        if (!topicText.trim()) {
          pushToast('Topic required', 'Enter a coding topic or pick one below.', 'warning');
          return;
        }
        const params = new URLSearchParams({
          practice: '1',
          company: effectiveCompany,
          topic: effectiveTopic,
          level: codingDifficulty,
          lang: language,
          seed: String(Date.now()),
        });
        navigate(`/interview/sandbox/coding?${params.toString()}`);
        return;
      }

      if (!roleTitle.trim()) {
        pushToast('Role required', 'Enter your target role.', 'warning');
        return;
      }

      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const hasResume = Boolean(resumeText.trim() && resumeText.trim().length >= 30);
      const created = createPracticeInterview({
        companyName: effectiveCompany,
        interviewType,
        experienceLevel,
        difficulty,
        durationMinutes,
        roleTitle: roleTitle.trim(),
        skills: skills.length ? skills : candidateProfile.skills,
        includeCoding: mode === 'interview_plus_coding',
        assessmentMode: mode === 'interview_plus_coding' ? 'interview_plus_coding' : 'interview_only',
        ...(hasResume
          ? {
              resumeFileName: resumeFileName || candidateProfile.resumeFileName,
              resumeText: resumeText.trim(),
              resumeParsed,
            }
          : {}),
      });

      const llmStatus = await getLlmStatus();
      if (llmStatus.configured) {
        const generated = await fetchLlmInterviewQuestions(
          created,
          usedInterviewQuestions,
          14_000
        );
        if (generated?.questions?.length) {
          updateInterview(created.id, { preloadedQuestions: generated.questions });
        }
      }
      navigate(`/interview/${created.id}/waiting-room`);
    } finally {
      setLaunching(false);
    }
  };

  const companyChipNames = Array.from(
    new Set([...QUICK_COMPANIES, ...COMPANY_PRESETS.map((c) => c.name)])
  ).slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Core Mode Selector Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {STUDIO_MODES.map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.99 }}
              onClick={() => setMode(item.id)}
              className={`group relative flex flex-col justify-between rounded-2xl border p-5 text-left transition-all cursor-pointer ${
                active
                  ? `${item.accentBorder} bg-gradient-to-br ${item.accentBg} bg-[#10182B] shadow-xl shadow-purple-500/15`
                  : 'border-white/10 bg-[#10182B]/75 hover:border-white/25 hover:bg-[#141F36]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                      active
                        ? `${item.accentBorder} bg-[#080D1A]/80 ${item.accentText}`
                        : 'border-white/10 bg-[#080D1A]/70 text-[#94A3B8] group-hover:text-white'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <Badge variant={active ? 'cyan' : 'neutral'}>{item.tag}</Badge>
                </div>

                <h2 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-[#F8FAFC]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">{item.description}</p>
              </div>

              <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3">
                {item.highlights.map((h) => (
                  <p key={h} className="flex items-center gap-1.5 text-[11px] text-[#CBD5E1]">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? item.accentText : 'text-[#64748B]'
                      }`}
                    />
                    {h}
                  </p>
                ))}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Focused Clean Configuration Panel (No Extra Side Bloat) */}
      <motion.div
        key={mode}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        <GlassCard glow className="space-y-5 p-6">
          {/* Target Company + Live PYQ Lookup Banner */}
          <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
                  <Building2 className="h-3.5 w-3.5" />
                  Target Company (Auto Web &amp; PYQ Lookup)
                </label>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <Globe className="h-3 w-3 text-[#22D3EE]" />
                  {fetchingCompany
                    ? `Looking up ${effectiveCompany}...`
                    : companyIntel.source === 'pyq-verified'
                    ? `${effectiveCompany} PYQ pattern loaded`
                    : companyIntel.source === 'web-summary'
                    ? `${effectiveCompany} web profile synced`
                    : `${effectiveCompany} tailored expectations`}
                </span>
              </div>

              <input
                type="text"
                value={companyText}
                onChange={(e) => setCompanyText(e.target.value)}
                placeholder="Enter any company (e.g., Zoho, Google, Flipkart, TCS, Stripe, OpenAI)..."
                className="w-full rounded-xl border border-white/15 bg-[#080D1A]/85 px-4 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#22D3EE]"
              />

              <div className="flex flex-wrap gap-1.5">
                {companyChipNames.map((name) => {
                  const active = companyText.trim().toLowerCase() === name.toLowerCase();
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setCompanyText(name)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                          : 'border-white/10 bg-[#080D1A]/60 text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>

              {/* Concise Company PYQ Context Pill */}
              <div className="rounded-xl border border-white/10 bg-[#080D1A]/70 px-4 py-2.5 text-xs text-[#CBD5E1]">
                <span className="font-semibold text-[#22D3EE]">{companyIntel.company} PYQ Focus: </span>
                {companyIntel.pyqFocus}
              </div>
          </div>

          {mode === 'coding' ? (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-2.5 lg:col-span-6">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#C4B5FD]">
                  <Layers className="h-3.5 w-3.5" />
                  Coding Topic
                </label>
                <input
                  type="text"
                  value={topicText}
                  onChange={(e) => setTopicText(e.target.value)}
                  placeholder="Type or pick any DSA topic..."
                  className="w-full rounded-xl border border-white/15 bg-[#080D1A]/85 px-4 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {CODING_TOPIC_PRESETS.map((topic) => {
                    const active = topicText.trim().toLowerCase() === topic.toLowerCase();
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setTopicText(topic)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-white'
                            : 'border-white/10 bg-[#080D1A]/60 text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4 lg:col-span-6">
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#22C55E]">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Difficulty
                  </label>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {DIFFICULTY_OPTIONS.map((opt) => {
                      const active = codingDifficulty === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setCodingDifficulty(opt.id);
                            if (
                              opt.id === 'Hard' &&
                              (topicText === 'Sliding Window & Rate Limiting' ||
                                topicText === 'Arrays & Hashing')
                            ) {
                              setTopicText('Advanced DSA');
                            }
                          }}
                          className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#22C55E] bg-[#22C55E]/15 text-white'
                              : 'border-white/10 bg-[#080D1A]/65 text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold">{opt.label}</p>
                            <span className="font-mono text-[10px] text-[#22D3EE]">{opt.avgAcc}</span>
                          </div>
                          <p className="mt-0.5 text-[10px] opacity-80">{opt.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#93C5FD]">
                    <Cpu className="h-3.5 w-3.5" />
                    Programming Language
                  </label>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {LANGUAGES.map((lang) => {
                      const active = language === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => setLanguage(lang.id)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
                              : 'border-white/10 bg-[#080D1A]/65 text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {lang.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#C4B5FD]">
                    <Briefcase className="h-3.5 w-3.5" />
                    Target Role &amp; Track
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      placeholder="Type any role..."
                      className="w-full rounded-xl border border-white/15 bg-[#080D1A]/85 px-4 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                    />
                    <select
                      aria-label="Interview Question Track"
                      value={interviewType}
                      onChange={(e) => setInterviewType(e.target.value as InterviewType)}
                      className="w-full rounded-xl border border-white/15 bg-[#080D1A] px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                    >
                      {[
                        'Full Stack Developer',
                        'Python',
                        'Java',
                        'SQL',
                        'AI/ML',
                        'Technical',
                        'Behavioral',
                        'HR',
                        'Custom',
                      ].map((t) => (
                        <option key={t} value={t}>
                          Track: {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_PRESETS.map((r) => {
                      const active = roleTitle.trim().toLowerCase() === r.label.toLowerCase();
                      return (
                        <button
                          key={r.label}
                          type="button"
                          onClick={() => handleSelectRole(r)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-white'
                              : 'border-white/10 bg-[#080D1A]/60 text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#93C5FD]">
                    Skills
                  </label>
                  <input
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="React, Python, SQL, System Design..."
                    className="w-full rounded-xl border border-white/15 bg-[#080D1A]/85 px-4 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#3B82F6]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_SKILLS.map((sk) => {
                      const active = skillsText
                        .split(',')
                        .some((s) => s.trim().toLowerCase() === sk.toLowerCase());
                      return (
                        <button
                          key={sk}
                          type="button"
                          onClick={() => toggleSkillToken(sk)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
                              : 'border-white/10 bg-[#080D1A]/60 text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {active ? `✓ ${sk}` : `+ ${sk}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-5">
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#22C55E]">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Experience Level
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {EXPERIENCE_LEVELS.map((lvl) => {
                      const active = experienceLevel === lvl.id;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => handleSelectExperience(lvl)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'border-[#22C55E] bg-[#22C55E]/15 text-white'
                              : 'border-white/10 bg-[#080D1A]/65 text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    <Clock className="h-3.5 w-3.5" />
                    Duration
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {DURATIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDurationMinutes(m)}
                        className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-all cursor-pointer ${
                          durationMinutes === m
                            ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
                            : 'border-white/10 bg-[#080D1A]/65 text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>

                {mode === 'interview_plus_coding' && (
                  <div className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#86EFAC]">
                          Optional Resume Grounding
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {resumeFileName
                            ? `Using ${resumeFileName} (${resumeParsed.projects.length} projects, ${resumeParsed.skills.length} skills)`
                            : 'Attach a resume so Aria mixes project questions with coding.'}
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#86EFAC] hover:bg-[#22C55E]/25">
                        <Upload className="h-3 w-3" />
                        {resumeParsing ? 'Parsing...' : resumeFileName ? 'Replace' : 'Attach Resume'}
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.txt,.md"
                          onChange={(e) => void handleStudioResumeUpload(e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <Button size="lg" className="w-full" disabled={launching || resumeParsing} onClick={() => void handleLaunch()}>
            {mode === 'coding' ? (
              <Play className="h-4 w-4" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            {launching
              ? `Loading ${effectiveCompany} Questions...`
              : mode === 'coding'
              ? `Start ${effectiveCompany} Coding (${codingDifficulty} • ${LANGUAGES.find((l) => l.id === language)?.label})`
              : mode === 'interview_plus_coding'
              ? `Start ${effectiveCompany} Interview with Coding`
              : `Start ${effectiveCompany} Mock Interview`}
          </Button>
        </GlassCard>
      </motion.div>
    </div>
  );
}
