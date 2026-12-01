import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  Lightbulb,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { useApp } from '../../context/AppContext';

export function CandidateReportDetail() {
  const { id } = useParams();
  const { reports, pushToast } = useApp();
  const navigate = useNavigate();

  const report = reports.find((r) => r.id === id) ?? reports[0];

  if (!report) {
    return (
      <DashboardLayout title="Performance Report">
        <GlassCard className="p-8 text-center">
          <p className="text-sm text-[#94A3B8]">Report not found.</p>
          <Button className="mt-4" onClick={() => navigate('/candidate/reports')}>
            Back to Reports
          </Button>
        </GlassCard>
      </DashboardLayout>
    );
  }

  const radarData = report.categories.map((c) => ({
    subject: c.category.replace(' ability', '').replace(' skills', '').replace(' of answers', ''),
    score: c.score,
  }));

  const alerts = report.attentionAlerts ?? [];

  const handlePrintPdf = () => {
    pushToast('Preparing PDF export', 'Opening print-ready report layout.', 'info');
    window.print();
  };

  return (
    <DashboardLayout
      title={`Performance Report — ${report.jobTitle}`}
      subtitle={`${report.companyName} • ${report.experienceLevel} • ${report.interviewDate}`}
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => navigate('/candidate/reports')}>
            <ArrowLeft className="h-4 w-4" />
            All Reports
          </Button>
          <Button size="sm" onClick={handlePrintPdf}>
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </div>
      }
    >
      {report.terminatedByProctoring && (
        <GlassCard className="mb-6 border-[#EF4444]/40 bg-[#EF4444]/10 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
            <div className="text-xs">
              <p className="font-bold text-[#FCA5A5]">
                Session Terminated by Proctoring
              </p>
              <p className="mt-0.5 text-[#F8FAFC]">
                Reason: {report.terminationReason}
              </p>
            </div>
          </div>
        </GlassCard>
      )}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard glow className="p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="cyan">{report.companyName}</Badge>
                <Badge variant="purple">{report.experienceLevel}</Badge>
              </div>
              <h2 className="mt-2 text-xl font-bold text-[#F8FAFC]">{report.candidateName}</h2>
              <p className="text-xs text-[#94A3B8]">
                {report.durationMinutes} min mock session • {report.interviewType}
              </p>
            </div>
            <ScoreRing score={report.overallScore} size={88} label="Overall" />
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-center">
            <div>
              <p className="text-xl font-bold text-[#C4B5FD]">{report.technicalScore}%</p>
              <p className="text-[11px] text-[#94A3B8]">Technical</p>
            </div>
            <div>
              <p className="text-xl font-bold text-[#22D3EE]">{report.communicationScore}%</p>
              <p className="text-[11px] text-[#94A3B8]">Communication</p>
            </div>
            <div>
              <p className="text-xl font-bold text-[#86EFAC]">
                {report.codingScore !== null ? `${report.codingScore}%` : 'N/A'}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                {report.codingScore !== null ? 'Coding' : 'Interview Only'}
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-white/10 bg-[#080D1A]/75 p-4">
            <p className="text-xs font-semibold text-[#F8FAFC]">AI Interview Summary</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">{report.aiSummary}</p>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#22C55E]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Scored strictly on actual responses submitted (skipped answers = 0%).
            </p>
          </div>
        </GlassCard>

        <GlassCard className="p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-[#F8FAFC]">8-Category Evaluation Breakdown</h2>
          <p className="text-xs text-[#94A3B8]">
            Hover over vertices to inspect category scores grounded in interview evidence.
          </p>
          <div className="mt-2 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(148,163,184,0.2)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#10182B',
                    borderColor: 'rgba(139,92,246,0.35)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Radar
                  name="Score"
                  dataKey="score"
                  stroke="#8B5CF6"
                  fill="#8B5CF6"
                  fillOpacity={0.35}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      {/* Camera Attention & Focus Summary */}
      <GlassCard className="mt-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#22D3EE]" />
            <h2 className="text-base font-semibold text-[#F8FAFC]">Camera Focus &amp; Presence Coach</h2>
          </div>
          <Badge variant={alerts.length === 0 ? 'success' : 'warning'}>
            {alerts.length === 0 ? 'Steady Eye Contact & Focus' : `${alerts.length} Focus Alert(s) Logged`}
          </Badge>
        </div>
        {alerts.length === 0 ? (
          <p className="mt-2 text-xs text-[#94A3B8]">
            Great focus! No sustained head turns, looking away, or tab switches were detected during your session.
          </p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {alerts.map((al) => (
              <div
                key={al.id}
                className="flex items-start gap-2.5 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3 text-xs"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                <div>
                  <p className="font-semibold text-[#F8FAFC]">
                    {al.type} <span className="font-mono text-[11px] text-[#FCD34D]">({al.timestamp})</span>
                  </p>
                  <p className="text-[#94A3B8]">{al.detail}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      <GlassCard className="mt-6 p-6">
        <h2 className="text-base font-semibold text-[#F8FAFC]">Category Evidence Details</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {report.categories.map((cat) => (
            <div
              key={cat.category}
              className="rounded-xl border border-white/10 bg-[#080D1A]/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC]">{cat.category}</span>
                <span className="font-mono text-xs font-bold text-[#22D3EE]">{cat.score}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE]"
                  style={{ width: `${cat.score}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#94A3B8]">{cat.evidence}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <GlassCard className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[#22C55E]">
            <CheckCircle2 className="h-4 w-4" />
            Observations &amp; Strengths
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-[#F8FAFC]">
            {report.strengths.map((s) => (
              <li key={s} className="rounded-lg bg-[#22C55E]/8 px-3 py-2 text-xs">
                {s}
              </li>
            ))}
          </ul>

          <h3 className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#F59E0B]">
            <AlertCircle className="h-4 w-4" />
            Areas for Improvement &amp; Missing Concepts
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-[#94A3B8]">
            {report.weaknesses.map((w) => (
              <li key={w}>• {w}</li>
            ))}
          </ul>
          {report.missingConcepts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {report.missingConcepts.map((mc) => (
                <Badge key={mc} variant="warning">
                  Missing: {mc}
                </Badge>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[#22D3EE]">
            <Lightbulb className="h-4 w-4" />
            Improvement Suggestions &amp; Learning Topics
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-[#F8FAFC]">
            {report.improvementSuggestions.map((sug) => (
              <li key={sug} className="rounded-lg border border-white/10 bg-[#080D1A]/65 p-3">
                {sug}
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-2">
            {report.recommendedTopics.map((topic) => (
              <div
                key={topic.topic}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#8B5CF6]/25 bg-[#8B5CF6]/10 p-3"
              >
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">{topic.topic}</p>
                  <p className="text-[11px] text-[#94A3B8]">{topic.reason}</p>
                </div>
                <Badge variant="purple">{topic.estimatedHours}h</Badge>
              </div>
            ))}
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="mt-4 w-full"
            onClick={() => navigate('/candidate/learning')}
          >
            <BookOpen className="h-4 w-4" />
            Open Learning Plan
          </Button>
        </GlassCard>
      </div>

      {report.codingSummary && (
        <GlassCard className="mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-5 w-5 text-[#22D3EE]" />
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                Live Coding Assessment: {report.codingSummary.problemTitle}
              </h2>
            </div>
            <Badge variant="cyan">
              {report.codingSummary.language.toUpperCase()} • Score {report.codingSummary.score}%
            </Badge>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5 text-xs">
              <span className="text-[#94A3B8]">Test Cases Passed</span>
              <p className="mt-1 font-semibold text-[#22C55E]">
                Visible: {report.codingSummary.visiblePassed}/{report.codingSummary.visibleTotal} •
                Hidden: {report.codingSummary.hiddenPassed}/{report.codingSummary.hiddenTotal}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5 text-xs">
              <span className="text-[#94A3B8]">Time &amp; Space Complexity</span>
              <p className="mt-1 font-semibold text-[#F8FAFC]">
                {report.codingSummary.timeComplexity} / {report.codingSummary.spaceComplexity}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5 text-xs">
              <span className="text-[#94A3B8]">Code Quality</span>
              <p className="mt-1 text-[#F8FAFC]">{report.codingSummary.codeQualityFeedback}</p>
            </div>
          </div>
        </GlassCard>
      )}

      <GlassCard className="mt-6 p-6">
        <h2 className="text-base font-semibold text-[#F8FAFC]">Question-by-Question Transcript &amp; Feedback</h2>
        <div className="mt-4 space-y-4">
          {report.questions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant={q.questionType === 'Follow-up' ? 'purple' : 'blue'}>
                    Q{idx + 1} • {q.questionType}
                  </Badge>
                  {q.skipped && <Badge variant="error">Skipped</Badge>}
                </div>
                <span
                  className={`font-mono text-xs font-bold ${
                    q.score === 0 ? 'text-[#EF4444]' : 'text-[#22C55E]'
                  }`}
                >
                  Score: {q.score}/100
                </span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-[#F8FAFC]">{q.question}</p>
              <div className="mt-3 rounded-lg border border-white/5 bg-white/[0.03] p-3 text-xs text-[#94A3B8]">
                <span className="font-semibold text-[#F8FAFC]">Your Answer: </span>
                {q.candidateAnswer}
              </div>
              <p className="mt-2.5 text-xs text-[#22D3EE]">
                <span className="font-semibold">AI Feedback: </span>
                {q.aiFeedback}
              </p>
            </div>
          ))}
        </div>
      </GlassCard>
    </DashboardLayout>
  );
}
