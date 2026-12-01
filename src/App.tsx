import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from './components/ui/ToastContainer';
import { AppProvider, useApp } from './context/AppContext';
import { CandidateCodingList } from './pages/candidate/CandidateCodingList';
import { CandidateDashboard } from './pages/candidate/CandidateDashboard';
import { CandidateInterviews } from './pages/candidate/CandidateInterviews';
import { CandidateProfile } from './pages/candidate/CandidateProfile';
import { CandidateReportDetail } from './pages/candidate/CandidateReportDetail';
import { CandidateReportsList } from './pages/candidate/CandidateReportsList';
import { LearningRecommendations } from './pages/candidate/LearningRecommendations';
import { PracticeSetup } from './pages/candidate/PracticeSetup';
import { CodingAssessmentPage } from './pages/interview/CodingAssessmentPage';
import { InterviewWaitingRoom } from './pages/interview/InterviewWaitingRoom';
import { LiveAIInterview } from './pages/interview/LiveAIInterview';
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage';
import { LandingPage } from './pages/public/LandingPage';
import { LoginPage } from './pages/public/LoginPage';
import { SignupPage } from './pages/public/SignupPage';
import { SettingsPage } from './pages/shared/SettingsPage';
import { mediaSession } from './utils/mediaSession';

// Return to Home Page (/) on browser refresh / reload and release any active media streams
const navEntry = performance.getEntriesByType?.('navigation')?.[0] as
  | PerformanceNavigationTiming
  | undefined;
if (navEntry?.type === 'reload' && window.location.pathname !== '/') {
  mediaSession.stopAll();
  window.history.replaceState(null, '', '/');
}

function AuthProtected({ children }: { children: React.ReactNode }) {
  const { user } = useApp();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ForgotPasswordPage />} />

      {/* Candidate Mock Interview & Report Routes */}
      <Route
        path="/candidate"
        element={
          <AuthProtected>
            <CandidateDashboard />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/interviews"
        element={
          <AuthProtected>
            <CandidateInterviews />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/practice"
        element={
          <AuthProtected>
            <PracticeSetup />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/coding"
        element={
          <AuthProtected>
            <CandidateCodingList />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/reports"
        element={
          <AuthProtected>
            <CandidateReportsList />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/reports/:id"
        element={
          <AuthProtected>
            <CandidateReportDetail />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/learning"
        element={
          <AuthProtected>
            <LearningRecommendations />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/profile"
        element={
          <AuthProtected>
            <CandidateProfile />
          </AuthProtected>
        }
      />
      <Route
        path="/candidate/settings"
        element={
          <AuthProtected>
            <SettingsPage />
          </AuthProtected>
        }
      />
      <Route
        path="/settings"
        element={
          <AuthProtected>
            <SettingsPage />
          </AuthProtected>
        }
      />

      {/* Interview Execution Routes */}
      <Route
        path="/interview/:id/waiting-room"
        element={
          <AuthProtected>
            <InterviewWaitingRoom />
          </AuthProtected>
        }
      />
      <Route
        path="/interview/:id/live"
        element={
          <AuthProtected>
            <LiveAIInterview />
          </AuthProtected>
        }
      />
      <Route
        path="/interview/:id/coding"
        element={
          <AuthProtected>
            <CodingAssessmentPage />
          </AuthProtected>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
        <ToastContainer />
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
