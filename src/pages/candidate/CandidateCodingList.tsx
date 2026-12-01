import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { StudioLauncher } from '../../components/studio/StudioLauncher';

export function CandidateCodingList() {
  return (
    <DashboardLayout
      title="Assessment Studio"
      subtitle="Choose Coding, Mock Interview, or Interview with Coding — real output checking & LeetCode-style stats."
    >
      <StudioLauncher initialMode="coding" />
    </DashboardLayout>
  );
}
