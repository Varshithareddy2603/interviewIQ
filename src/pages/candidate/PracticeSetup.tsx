import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { StudioLauncher } from '../../components/studio/StudioLauncher';

export function PracticeSetup() {
  return (
    <DashboardLayout
      title="Assessment Studio"
      subtitle="Select Mock Interview, Coding, or Interview with Coding — customized for your target company & role."
    >
      <StudioLauncher initialMode="mock_interview" />
    </DashboardLayout>
  );
}
