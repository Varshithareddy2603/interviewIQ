import { ArrowRight, Award, CheckCircle2, Code2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { StudioLauncher } from '../../components/studio/StudioLauncher';
import { Badge } from '../../components/ui/Badge';
import { GlassCard } from '../../components/ui/GlassCard';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { useApp } from '../../context/AppContext';

export function CandidateDashboard() {
  const { user, candidateProfile, interviews, reports, codingSubmissions } = useApp();

  const firstName = candidateProfile.name.split(' ')[0] || 'Candidate';
  const greeting =
    user?.isFirstLogin || (reports.length === 0 && codingSubmissions.length === 0)
      ? `Welcome, ${firstName}`
      : `Welcome back, ${firstName}`;

  const completedInterviews = interviews.filter((i) => i.status === 'Completed').length;
  const acceptedCoding = codingSubmissions.filter(
    (c) => c.verdict === 'Accepted' || c.score === 100
  ).length;
  const avgScore =
    reports.length > 0
      ? `${Math.round(reports.reduce((a, b) => a + b.overallScore, 0) / reports.length)}%`
      : codingSubmissions.length > 0
      ? `${Math.round(
          codingSubmissions.reduce((a, b) => a + (b.acceptanceRate ?? b.score), 0) /
            codingSubmissions.length
        )}% Acc`
      : '—';

  const chartData = reports
    .slice()
    .reverse()
    .map((r, idx) => ({
      name: `${r.companyName} #${idx + 1}`,
      overall: r.overallScore,
      technical: r.technicalScore,
      communication: r.communicationScore,
    }));

  const latestReport = reports[0];

  return (
    <DashboardLayout
      title={greeting}
      subtitle="Pick one of the 3 modes below — Mock Interview, Coding, or Interview with Coding."
    >
      {/* Compact Real Stats Header Strip */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <GlassCard className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[11px] font-medium text-[#94A3B8]">Interviews Completed</p>
            <p className="font-[family-name:var(--font-display)] text-xl font-bold text-[#F8FAFC]">
              {completedInterviews}
            </p>
          </div>
          <CheckCircle2 className="h-5 w-5 text-[#22C55E]" />
        </GlassCard>

        <GlassCard className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[11px] font-medium text-[#94A3B8]">Coding Accepted</p>
            <p className="font-[family-name:var(--font-display)] text-xl font-bold text-[#F8FAFC]">
              {acceptedCoding} / {codingSubmissions.length}
            </p>
          </div>
          <Code2 className="h-5 w-5 text-[#22D3EE]" />
        </GlassCard>

        <GlassCard className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[11px] font-medium text-[#94A3B8]">Average Performance</p>
            <p className="font-[family-name:var(--font-display)] text-xl font-bold text-[#C4B5FD]">
              {avgScore}
            </p>
          </div>
          <Award className="h-5 w-5 text-[#8B5CF6]" />
        </GlassCard>
      </div>

      {/* Centerpiece 3-Option Interactive Studio */}
      <StudioLauncher initialMode="mock_interview" />

      {/* Score Analytics & Latest Report (only shown once sessions exist) */}
      {reports.length > 0 && (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <GlassCard className="p-5 lg:col-span-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#F8FAFC]">Interview Progression</h2>
                <p className="text-xs text-[#94A3B8]">
                  Score trend across your completed sessions
                </p>
              </div>
              <Badge variant="success">{reports.length} Completed</Badge>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="candOverall" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="candComm" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#10182B',
                      borderColor: 'rgba(139,92,246,0.35)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="overall" name="Overall" stroke="#8B5CF6" fill="url(#candOverall)" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="technical" name="Technical" stroke="#3B82F6" fill="none" strokeWidth={2} />
                  <Area type="monotone" dataKey="communication" name="Communication" stroke="#22D3EE" fill="url(#candComm)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <GlassCard className="flex flex-col justify-between p-5 lg:col-span-4">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F8FAFC]">Latest AI Report</h2>
                <ScoreRing score={latestReport.overallScore} size={54} />
              </div>
              <p className="mt-3 text-xs font-semibold text-[#22D3EE]">
                {latestReport.companyName} • {latestReport.jobTitle}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                {latestReport.aiSummary}
              </p>
            </div>
            <Link
              to={`/candidate/reports/${latestReport.id}`}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#22D3EE] hover:underline"
            >
              Open Full Report <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </GlassCard>
        </div>
      )}
    </DashboardLayout>
  );
}
