import { Calendar, Clock, Code2, Mic, RotateCcw, Search, Video } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { useApp } from '../../context/AppContext';
import type { Interview, InterviewStatus } from '../../types';

const STATUS_FILTERS: Array<'All' | InterviewStatus> = [
  'All',
  'In Progress',
  'Completed',
  'Terminated',
];

export function CandidateInterviews() {
  const { interviews, createPracticeInterview } = useApp();
  const navigate = useNavigate();

  const handleRestartFresh = (item: Interview) => {
    const fresh = createPracticeInterview({
      companyName: item.companyName,
      interviewType: item.interviewType,
      experienceLevel: item.experienceLevel,
      difficulty: item.difficulty,
      durationMinutes: item.durationMinutes,
      roleTitle: item.jobTitle,
      skills: item.requiredSkills,
      includeCoding: item.assessmentMode === 'interview_plus_coding',
      assessmentMode: item.assessmentMode,
      resumeFileName: item.resumeFileName,
      resumeText: item.resumeText,
      resumeParsed: item.resumeParsed,
    });
    navigate(`/interview/${fresh.id}/waiting-room`);
  };
  const [statusFilter, setStatusFilter] = useState<'All' | InterviewStatus>('All');
  const [query, setQuery] = useState('');

  const filtered = interviews.filter((i) => {
    const matchesStatus = statusFilter === 'All' || i.status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      i.companyName.toLowerCase().includes(q) ||
      i.jobTitle.toLowerCase().includes(q) ||
      i.interviewType.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const badgeVariant = (status: InterviewStatus) => {
    switch (status) {
      case 'Upcoming':
        return 'cyan' as const;
      case 'In Progress':
        return 'warning' as const;
      case 'Completed':
        return 'success' as const;
      case 'Terminated':
        return 'error' as const;
      case 'Expired':
        return 'neutral' as const;
    }
  };

  return (
    <DashboardLayout
      title="My Mock Interviews"
      subtitle="Resume active sessions or inspect reports for completed mock interviews."
      actions={
        <Button size="sm" onClick={() => navigate('/candidate/practice')}>
          <Mic className="h-4 w-4" />
          New Mock Interview
        </Button>
      }
    >
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#8B5CF6] text-white shadow shadow-purple-500/25'
                  : 'border border-white/10 bg-[#10182B] text-[#94A3B8] hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, role, type..."
            className="w-full rounded-xl border border-white/10 bg-[#10182B] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <GlassCard className="p-12 text-center">
          <p className="text-base font-semibold text-[#F8FAFC]">No mock interviews yet</p>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Choose a company and role to launch your first AI mock interview.
          </p>
          <Button className="mt-5" onClick={() => navigate('/candidate/practice')}>
            Choose Role &amp; Company
          </Button>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const hasCoding = item.assessmentMode === 'interview_plus_coding';
            const dt = new Date(item.scheduledAt);
            const dateLabel = Number.isNaN(dt.getTime())
              ? item.scheduledAt
              : dt.toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

            return (
              <GlassCard key={item.id} hover className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
                        {item.companyName}
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-[#F8FAFC]">{item.jobTitle}</h2>
                    </div>
                    <Badge variant={badgeVariant(item.status)}>{item.status}</Badge>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Badge variant="purple">{item.interviewType}</Badge>
                    <Badge variant="neutral">{item.difficulty}</Badge>
                    {hasCoding ? (
                      <Badge variant="blue">
                        <Code2 className="h-3 w-3" />
                        Includes Coding
                      </Badge>
                    ) : (
                      <Badge variant="neutral">Interview Only</Badge>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#8B5CF6]" />
                      {dateLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#22D3EE]" />
                      {item.durationMinutes} minutes
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-4">
                  {(item.status === 'Upcoming' || item.status === 'In Progress') && (
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => navigate(`/interview/${item.id}/waiting-room`)}
                    >
                      <Video className="h-4 w-4" />
                      {item.status === 'In Progress' ? 'Resume Interview' : 'Start Interview'}
                    </Button>
                  )}

                  {(item.status === 'Completed' || item.status === 'Terminated') && item.reportId && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => navigate(`/candidate/reports/${item.reportId}`)}
                    >
                      View Performance Report
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRestartFresh(item)}
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#22D3EE]" />
                    Restart (Fresh Questions)
                  </Button>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
