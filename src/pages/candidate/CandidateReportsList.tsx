import { ArrowRight, Code2, FileBarChart2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { useApp } from '../../context/AppContext';

export function CandidateReportsList() {
  const { reports } = useApp();
  const navigate = useNavigate();

  return (
    <DashboardLayout
      title="Performance Reports"
      subtitle="Detailed, evidence-based AI feedback across your completed mock interviews."
    >
      {reports.length === 0 ? (
        <GlassCard className="p-12 text-center">
          <FileBarChart2 className="mx-auto h-10 w-10 text-[#94A3B8]" />
          <h2 className="mt-3 text-lg font-semibold">No performance reports yet</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Select a role and company to complete your first mock interview and unlock your 8-axis report.
          </p>
          <Button className="mt-5" onClick={() => navigate('/candidate/practice')}>
            Start Mock Interview
          </Button>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reports.map((rep) => (
            <GlassCard key={rep.id} hover className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
                    {rep.companyName}
                  </p>
                  <h2 className="mt-1 truncate text-lg font-bold text-[#F8FAFC]">{rep.jobTitle}</h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    {rep.interviewDate} • {rep.durationMinutes} min • {rep.interviewType}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge variant="purple">Technical: {rep.technicalScore}%</Badge>
                    <Badge variant="cyan">Communication: {rep.communicationScore}%</Badge>
                    {rep.codingScore !== null && (
                      <Badge variant="blue">
                        <Code2 className="h-3 w-3" />
                        Coding: {rep.codingScore}%
                      </Badge>
                    )}
                  </div>
                </div>
                <ScoreRing score={rep.overallScore} size={68} label="Overall" />
              </div>

              <p className="mt-4 line-clamp-2 text-xs leading-relaxed text-[#94A3B8]">
                {rep.aiSummary}
              </p>

              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3.5">
                <span className="text-xs text-[#94A3B8]">{rep.questions.length} Q&amp;A evaluated</span>
                <Button size="sm" onClick={() => navigate(`/candidate/reports/${rep.id}`)}>
                  View Detailed Report
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
