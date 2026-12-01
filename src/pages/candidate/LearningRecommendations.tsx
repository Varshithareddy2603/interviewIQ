import { BookOpen, Clock, Play, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { useApp } from '../../context/AppContext';
import { LEARNING_CATALOG } from '../../data/mockData';
import type { InterviewType } from '../../types';

export function LearningRecommendations() {
  const { reports, candidateProfile, createPracticeInterview } = useApp();
  const navigate = useNavigate();

  const reportTopics = reports.flatMap((r) => r.recommendedTopics);

  const handleQuickPractice = (track: InterviewType, title: string) => {
    const session = createPracticeInterview({
      companyName: 'General Tech',
      interviewType: track,
      experienceLevel: 'Mid-Level (2-5 yrs)',
      difficulty: 'Intermediate',
      durationMinutes: 30,
      roleTitle: `${title} Drill`,
      skills: [track, ...candidateProfile.skills.slice(0, 3)],
      includeCoding: false,
    });
    navigate(`/interview/${session.id}/waiting-room`);
  };

  return (
    <DashboardLayout
      title="Learning Plan"
      subtitle="Targeted modules generated from missing concepts in your completed mock interview reports."
    >
      {reportTopics.length > 0 && (
        <GlassCard glow className="mb-6 p-5">
          <div className="flex items-center gap-2 text-[#22D3EE]">
            <Sparkles className="h-4 w-4" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">
              From Your Completed Mock Interviews
            </h2>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {reportTopics.map((t) => (
              <div
                key={t.topic}
                className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#080D1A]/75 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#F8FAFC]">{t.topic}</span>
                    <Badge
                      variant={
                        t.priority === 'High'
                          ? 'warning'
                          : t.priority === 'Medium'
                          ? 'cyan'
                          : 'neutral'
                      }
                    >
                      {t.priority} Priority
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">{t.reason}</p>
                </div>
                <span className="shrink-0 font-mono text-xs text-[#C4B5FD]">~{t.estimatedHours}h</span>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {LEARNING_CATALOG.map((item) => (
          <GlassCard key={item.id} hover className="flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="purple">{item.category}</Badge>
                <span className="inline-flex items-center gap-1 text-xs text-[#94A3B8]">
                  <Clock className="h-3.5 w-3.5" />
                  {item.duration}
                </span>
              </div>
              <h3 className="mt-3 flex items-start gap-2 text-base font-bold text-[#F8FAFC]">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#22D3EE]" />
                {item.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">{item.description}</p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5">
              <Badge variant="neutral">{item.level}</Badge>
              <Button
                size="sm"
                onClick={() => handleQuickPractice(item.practiceType, item.title)}
              >
                <Play className="h-3.5 w-3.5" />
                Practice Topic
              </Button>
            </div>
          </GlassCard>
        ))}
      </div>
    </DashboardLayout>
  );
}
