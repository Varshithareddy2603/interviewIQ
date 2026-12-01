import React, { useMemo, useState } from 'react';
import { Code2, FileText, History, MessageSquareText, Plus, Save, Search, Upload, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { useApp } from '../../context/AppContext';
import type { CodingLanguage } from '../../types';
import { analyzeResumeText, parseResumeFile } from '../../utils/resumeParser';
import { uploadAndExtractResumeForAi } from '../../utils/llmQuestionClient';

const ALL_LANGUAGES: { id: CodingLanguage; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'java', label: 'Java' },
  { id: 'cpp', label: 'C++' },
  { id: 'c', label: 'C' },
];

export function CandidateProfile() {
  const { candidateProfile, reports, codingSubmissions, updateCandidateProfile, pushToast } = useApp();
  const navigate = useNavigate();

  const [form, setForm] = useState(candidateProfile);
  const [newSkill, setNewSkill] = useState('');
  const [newInterest, setNewInterest] = useState('');
  const [historyTab, setHistoryTab] = useState<'interview' | 'coding'>('interview');
  const [historyQuery, setHistoryQuery] = useState('');

  const interviewQuestionHistory = useMemo(
    () =>
      reports.flatMap((rep) =>
        rep.questions.map((q, idx) => ({
          key: `${rep.id}-${q.id}-${idx}`,
          reportId: rep.id,
          companyName: rep.companyName,
          jobTitle: rep.jobTitle,
          experienceLevel: rep.experienceLevel,
          interviewDate: rep.interviewDate,
          question: q.question,
          questionType: q.questionType,
          candidateAnswer: q.candidateAnswer,
          aiFeedback: q.aiFeedback,
          score: q.score,
          skipped: Boolean(q.skipped),
        }))
      ),
    [reports]
  );

  const filteredInterviewHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return interviewQuestionHistory;
    return interviewQuestionHistory.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.jobTitle.toLowerCase().includes(q) ||
        item.candidateAnswer.toLowerCase().includes(q)
    );
  }, [historyQuery, interviewQuestionHistory]);

  const filteredCodingHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return codingSubmissions;
    return codingSubmissions.filter(
      (sub) =>
        sub.problemTitle.toLowerCase().includes(q) ||
        sub.companyName.toLowerCase().includes(q) ||
        sub.topic.toLowerCase().includes(q)
    );
  }, [codingSubmissions, historyQuery]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCandidateProfile(form);
  };

  const addSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed || form.skills.includes(trimmed)) return;
    setForm((p) => ({ ...p, skills: [...p.skills, trimmed] }));
    setNewSkill('');
  };

  const addInterest = () => {
    const trimmed = newInterest.trim();
    if (!trimmed || form.careerInterests.includes(trimmed)) return;
    setForm((p) => ({ ...p, careerInterests: [...p.careerInterests, trimmed] }));
    setNewInterest('');
  };

  const toggleLanguage = (lang: CodingLanguage) => {
    setForm((p) => ({
      ...p,
      preferredLanguages: p.preferredLanguages.includes(lang)
        ? p.preferredLanguages.filter((l) => l !== lang)
        : [...p.preferredLanguages, lang],
    }));
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const today = new Date().toISOString().slice(0, 10);
    const parsedRes = await parseResumeFile(file);
    const aiRes = await uploadAndExtractResumeForAi(file, parsedRes.text);
    const finalText = aiRes.text || parsedRes.text;
    const finalParsed =
      aiRes.structured &&
      (aiRes.structured.skills.length > 0 ||
        aiRes.structured.projects.length > 0 ||
        aiRes.structured.experienceItems.length > 0)
        ? aiRes.structured
        : finalText
        ? analyzeResumeText(finalText)
        : parsedRes.parsed;

    const warningMsg =
      !finalText && parsedRes.isPdf
        ? aiRes.error || 'PDF requires GEMINI_API_KEY in .env to parse cleanly with native multimodal vision.'
        : parsedRes.warning;

    setForm((p) => ({
      ...p,
      resumeFileName: file.name,
      resumeUploadedAt: today,
      resumeText: finalText || p.resumeText,
      resumeParsed:
        finalParsed.skills.length || finalParsed.projects.length || finalParsed.highlights.length
          ? finalParsed
          : p.resumeParsed,
      skills:
        finalParsed.skills.length > 0
          ? Array.from(new Set([...finalParsed.skills, ...p.skills])).slice(0, 20)
          : p.skills,
    }));
    pushToast(
      warningMsg ? 'Resume Needs Attention' : 'Resume Parsed cleanly with AI',
      warningMsg ||
        `${file.name} extracted (${finalParsed.skills.length} skills, ${finalParsed.projects.length} projects).`,
      warningMsg ? 'warning' : 'success'
    );
  };

  return (
    <DashboardLayout
      role="candidate"
      title="Candidate Profile"
      subtitle="Keep your resume, skills, and preferred languages updated for personalized AI questions."
    >
      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="space-y-5 p-6 lg:col-span-4">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#3B82F6] text-2xl font-bold text-white shadow-lg shadow-purple-500/25">
              {form.avatarInitials}
            </div>
            <h2 className="mt-3 text-lg font-bold text-[#F8FAFC]">{form.name}</h2>
            <p className="text-xs text-[#94A3B8]">{form.title}</p>
            <Badge variant="cyan" className="mt-2">
              {form.experienceYears} experience
            </Badge>
          </div>

          <div className="rounded-xl border border-dashed border-white/20 bg-[#080D1A]/70 p-4 text-center">
            <FileText className="mx-auto h-6 w-6 text-[#22D3EE]" />
            <p className="mt-2 text-xs font-semibold text-[#F8FAFC]">
              {form.resumeFileName || 'No resume uploaded yet'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {form.resumeUploadedAt ? `Uploaded ${form.resumeUploadedAt}` : 'PDF, DOCX, or TXT supported'}
            </p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:bg-white/10">
              <Upload className="h-3.5 w-3.5" />
              {form.resumeFileName ? 'Replace Resume' : 'Upload Resume'}
              <input type="file" accept=".pdf,.doc,.docx,.txt,.md" className="sr-only" onChange={(e) => void handleResumeUpload(e)} />
            </label>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Preferred Programming Languages
            </p>
            <div className="flex flex-wrap gap-2">
              {ALL_LANGUAGES.map((lang) => {
                const active = form.preferredLanguages.includes(lang.id);
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => toggleLanguage(lang.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-white'
                        : 'border-white/10 bg-[#080D1A]/60 text-[#94A3B8]'
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>
        </GlassCard>

        <GlassCard className="space-y-5 p-6 lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Full Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Headline / Role</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Education</label>
              <input
                type="text"
                value={form.education}
                onChange={(e) => setForm((p) => ({ ...p, education: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Experience Summary</label>
            <textarea
              rows={3}
              value={form.experienceSummary}
              onChange={(e) => setForm((p) => ({ ...p, experienceSummary: e.target.value }))}
              className="w-full resize-y rounded-xl border border-white/15 bg-[#080D1A]/80 p-3.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
            />
          </div>

          {/* Skills */}
          <div>
            <label className="mb-2 block text-xs font-medium text-[#94A3B8]">Technical Skills</label>
            <div className="flex flex-wrap gap-2">
              {form.skills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-3 py-1 text-xs font-medium text-[#C4B5FD]"
                >
                  {skill}
                  <button
                    type="button"
                    aria-label={`Remove ${skill}`}
                    onClick={() =>
                      setForm((p) => ({ ...p, skills: p.skills.filter((s) => s !== skill) }))
                    }
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder="Add skill (e.g. Kubernetes)"
                className="flex-1 rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addSkill}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
          </div>

          {/* Career Interests */}
          <div>
            <label className="mb-2 block text-xs font-medium text-[#94A3B8]">Career Interests</label>
            <div className="flex flex-wrap gap-2">
              {form.careerInterests.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/15 px-3 py-1 text-xs font-medium text-[#67E8F9]"
                >
                  {item}
                  <button
                    type="button"
                    aria-label={`Remove ${item}`}
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        careerInterests: p.careerInterests.filter((c) => c !== item),
                      }))
                    }
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={newInterest}
                onChange={(e) => setNewInterest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addInterest();
                  }
                }}
                placeholder="Add career interest"
                className="flex-1 rounded-xl border border-white/15 bg-[#080D1A]/80 px-3.5 py-2 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addInterest}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
          </div>

          <div className="flex justify-end border-t border-white/10 pt-4">
            <Button type="submit">
              <Save className="h-4 w-4" />
              Save Profile Changes
            </Button>
          </div>
        </GlassCard>
      </form>

      {/* Submitted Questions & Coding History Tracker */}
      <GlassCard className="mt-6 space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#8B5CF6]/15 text-[#C4B5FD]">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F8FAFC]">
                Submitted Questions &amp; Coding History
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Every interview Q&amp;A prompt and standalone coding submission tracked across your sessions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoryTab('interview')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                historyTab === 'interview'
                  ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-white'
                  : 'border-white/10 bg-[#080D1A]/60 text-[#94A3B8] hover:text-white'
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5 text-[#C4B5FD]" />
              Interview Questions ({interviewQuestionHistory.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('coding')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                historyTab === 'coding'
                  ? 'border-[#22D3EE] bg-[#22D3EE]/20 text-white'
                  : 'border-white/10 bg-[#080D1A]/60 text-[#94A3B8] hover:text-white'
              }`}
            >
              <Code2 className="h-3.5 w-3.5 text-[#22D3EE]" />
              Coding Submissions ({codingSubmissions.length})
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#94A3B8]" />
          <input
            type="text"
            value={historyQuery}
            onChange={(e) => setHistoryQuery(e.target.value)}
            placeholder="Filter submitted history by company, topic, role, or question text..."
            className="w-full rounded-xl border border-white/15 bg-[#080D1A]/80 py-2 pl-10 pr-4 text-xs text-[#F8FAFC] outline-none focus:border-[#22D3EE]"
          />
        </div>

        {historyTab === 'interview' ? (
          filteredInterviewHistory.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#080D1A]/60 p-6 text-center text-xs text-[#94A3B8]">
              No submitted interview questions recorded yet. Complete an AI mock interview to track
              every prompt, answer, and score here.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInterviewHistory.map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="cyan">{item.companyName}</Badge>
                      <Badge variant="purple">{item.jobTitle}</Badge>
                      <Badge variant="neutral">{item.questionType}</Badge>
                      <span className="text-[11px] text-[#94A3B8]">{item.interviewDate}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          item.skipped
                            ? 'neutral'
                            : item.score >= 70
                            ? 'success'
                            : item.score >= 45
                            ? 'warning'
                            : 'error'
                        }
                      >
                        {item.skipped ? 'Skipped • 0%' : `Score: ${item.score}%`}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => navigate(`/candidate/reports/${item.reportId}`)}
                        className="text-[11px] font-semibold text-[#22D3EE] hover:underline cursor-pointer"
                      >
                        Full Report
                      </button>
                    </div>
                  </div>
                  <p className="mt-2.5 text-sm font-semibold text-[#F8FAFC]">{item.question}</p>
                  <div className="mt-2 rounded-lg border border-white/5 bg-white/[0.02] p-2.5 text-[#CBD5E1]">
                    <span className="font-semibold text-[#94A3B8]">Your Answer: </span>
                    {item.candidateAnswer}
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                    <strong className="text-[#C4B5FD]">AI Feedback:</strong> {item.aiFeedback}
                  </p>
                </div>
              ))}
            </div>
          )
        ) : filteredCodingHistory.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#080D1A]/60 p-6 text-center text-xs text-[#94A3B8]">
            No coding submissions recorded yet. Solve a challenge in the separate Coding Section to
            track your submissions here.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredCodingHistory.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="cyan">{sub.companyName}</Badge>
                    <Badge variant="purple">{sub.topic}</Badge>
                    <Badge
                      variant={
                        sub.difficulty === 'Easy'
                          ? 'success'
                          : sub.difficulty === 'Medium'
                          ? 'warning'
                          : 'error'
                      }
                    >
                      {sub.difficulty}
                    </Badge>
                    <Badge variant="neutral">{sub.language.toUpperCase()}</Badge>
                    <span className="text-[11px] text-[#94A3B8]">{sub.submittedAt}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {sub.terminatedByProctoring && <Badge variant="error">Terminated</Badge>}
                    {sub.verdict && (
                      <Badge variant={sub.verdict === 'Accepted' ? 'success' : 'error'}>
                        {sub.verdict}
                      </Badge>
                    )}
                    <Badge variant={sub.score >= 70 ? 'success' : sub.score > 0 ? 'warning' : 'error'}>
                      {sub.acceptanceRate !== undefined ? `Acc: ${sub.acceptanceRate}%` : `Score: ${sub.score}%`}
                    </Badge>
                  </div>
                </div>
                <p className="mt-2 text-sm font-bold text-[#F8FAFC]">{sub.problemTitle}</p>
                <p className="mt-1 text-[11px] text-[#94A3B8]">
                  Passed: {sub.visiblePassed + sub.hiddenPassed}/{sub.visibleTotal + sub.hiddenTotal}{' '}
                  ({sub.visiblePassed}/{sub.visibleTotal} visible • {sub.hiddenPassed}/{sub.hiddenTotal} hidden)
                  {sub.runtimeMs !== undefined ? ` • ${sub.runtimeMs}ms / ${sub.memoryMb}MB` : ''} •{' '}
                  Time: {Math.floor(sub.timeTakenSecs / 60)}m {sub.timeTakenSecs % 60}s{' '}
                  {sub.submittedEarly ? '(Submitted Early)' : ''}
                </p>
                <pre className="mt-2 max-h-36 overflow-auto rounded-lg border border-white/10 bg-[#080D1A] p-2.5 font-mono text-[11px] text-[#93C5FD]">
                  {sub.submittedCode}
                </pre>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </DashboardLayout>
  );
}
