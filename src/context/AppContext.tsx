import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_CANDIDATE_PROFILE,
  INITIAL_SETTINGS,
} from '../data/mockData';
import type {
  AccommodationSettings,
  AppNotification,
  AssessmentMode,
  AttentionAlert,
  AuthUser,
  CandidateProfileData,
  CandidateReport,
  CodingEvaluationSummary,
  DifficultyLevel,
  ExperienceLevel,
  Interview,
  InterviewType,
  ParsedResumeData,
  QuestionEvaluation,
  StandaloneCodingSubmission,
  UserSettings,
} from '../types';
import { buildReportFromInterview, resolveCodingProblem } from '../utils/aiSimulator';
import { resolveCompanyTier } from '../data/verifiedQuestionBank';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'error';
}

interface StoredCandidateAccount {
  user: AuthUser;
  password?: string;
  profile: CandidateProfileData;
  interviews: Interview[];
  reports: CandidateReport[];
  notifications: AppNotification[];
  settings: UserSettings;
  codingSubmissions?: StandaloneCodingSubmission[];
  seenCodingProblemIds?: string[];
  usedInterviewQuestions?: string[];
}

interface PersistedStorage {
  activeEmail: string | null;
  rememberMe?: boolean;
  rememberedEmail?: string | null;
  accounts: Record<string, StoredCandidateAccount>;
}

export interface SavedCredentialSummary {
  email: string;
  name: string;
  hasPassword: boolean;
  passwordHint?: string;
  interviewsCount: number;
  codingCount: number;
}

interface PracticeSetupInput {
  companyName: string;
  interviewType: InterviewType;
  experienceLevel: ExperienceLevel;
  difficulty: DifficultyLevel;
  durationMinutes: 15 | 30 | 45 | 60;
  roleTitle: string;
  skills: string[];
  includeCoding: boolean;
  assessmentMode?: AssessmentMode;
  resumeFileName?: string;
  resumeText?: string;
  resumeParsed?: ParsedResumeData;
}

interface AuthResult {
  ok: boolean;
  error?: string;
}

interface AppContextValue {
  user: AuthUser | null;
  candidateProfile: CandidateProfileData;
  interviews: Interview[];
  reports: CandidateReport[];
  notifications: AppNotification[];
  settings: UserSettings;
  codingSubmissions: StandaloneCodingSubmission[];
  seenCodingProblemIds: string[];
  usedInterviewQuestions: string[];
  savedCredentials: SavedCredentialSummary[];
  rememberedEmail: string | null;
  toasts: ToastItem[];
  pushToast: (
    title: string,
    description?: string,
    variant?: ToastItem['variant'],
    durationMs?: number
  ) => void;
  dismissToast: (id: string) => void;
  login: (payload: {
    email: string;
    password?: string;
    name?: string;
    rememberMe?: boolean;
    isOAuth?: boolean;
  }) => AuthResult;
  signup: (payload: {
    name: string;
    email: string;
    password: string;
    rememberMe?: boolean;
  }) => AuthResult;
  resetAccountPassword: (email: string, newPassword: string) => AuthResult;
  getSavedPasswordForQuickFill: (email: string) => string | undefined;
  verifyEmail: () => void;
  logout: () => void;
  updateCandidateProfile: (patch: Partial<CandidateProfileData>) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  createPracticeInterview: (input: PracticeSetupInput) => Interview;
  updateInterview: (id: string, patch: Partial<Interview>) => void;
  saveAccommodations: (interviewId: string, acc: AccommodationSettings) => void;
  completeInterviewSession: (
    interviewId: string,
    evaluations: QuestionEvaluation[],
    codingSummary?: CodingEvaluationSummary,
    attentionAlerts?: AttentionAlert[],
    terminationReason?: string
  ) => CandidateReport;
  attachCodingToReport: (interviewId: string, codingSummary: CodingEvaluationSummary) => CandidateReport | null;
  recordCodingSubmission: (sub: StandaloneCodingSubmission) => void;
  markCodingProblemSeen: (problemId: string) => void;
  recordUsedInterviewQuestions: (questions: string[]) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearMyHistory: () => void;
}

const STORAGE_KEY = 'interviewiq_candidate_accounts_v2';
const TAB_AUTH_KEY = 'interviewiq_tab_auth_v1';

function loadStorage(): PersistedStorage {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { activeEmail: null, rememberMe: false, rememberedEmail: null, accounts: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedStorage>;

    const navEntry = performance.getEntriesByType?.('navigation')?.[0] as
      | PerformanceNavigationTiming
      | undefined;
    const isReload = navEntry?.type === 'reload';
    const hasTabSession = window.sessionStorage.getItem(TAB_AUTH_KEY) === '1';
    const keepSession = Boolean(parsed.rememberMe) || (hasTabSession && !isReload);

    if (!keepSession) {
      window.sessionStorage.removeItem(TAB_AUTH_KEY);
    }

    return {
      activeEmail: keepSession ? (parsed.activeEmail ?? null) : null,
      rememberMe: Boolean(parsed.rememberMe),
      rememberedEmail: parsed.rememberedEmail ?? null,
      accounts: parsed.accounts ?? {},
    };
  } catch {
    return { activeEmail: null, rememberMe: false, rememberedEmail: null, accounts: {} };
  }
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<PersistedStorage>(loadStorage);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore quota errors
    }
  }, [store]);

  const activeAccount: StoredCandidateAccount | null =
    store.activeEmail && store.accounts[store.activeEmail]
      ? store.accounts[store.activeEmail]
      : null;

  const user = activeAccount?.user ?? null;
  const candidateProfile =
    activeAccount?.profile ?? DEFAULT_CANDIDATE_PROFILE('Candidate', 'candidate@example.com');
  const interviews = activeAccount?.interviews ?? [];
  const reports = activeAccount?.reports ?? [];
  const notifications = activeAccount?.notifications ?? [];
  const settings = activeAccount?.settings ?? INITIAL_SETTINGS;
  const codingSubmissions = activeAccount?.codingSubmissions ?? [];
  const seenCodingProblemIds = activeAccount?.seenCodingProblemIds ?? [];
  const usedInterviewQuestions = activeAccount?.usedInterviewQuestions ?? [];
  const savedCredentials: SavedCredentialSummary[] = Object.values(store.accounts).map((acc) => ({
    email: acc.user.email,
    name: acc.user.name,
    hasPassword: Boolean(acc.password),
    passwordHint: acc.password ? '•'.repeat(Math.min(10, acc.password.length)) : undefined,
    interviewsCount: acc.interviews.length,
    codingCount: (acc.codingSubmissions ?? []).length,
  }));

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const pushToast = (
    title: string,
    description?: string,
    variant: ToastItem['variant'] = 'info',
    durationMs = 6500
  ) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, description, variant }]);
    window.setTimeout(() => dismissToast(id), durationMs);
  };

  const updateActiveAccount = (
    updater: (acc: StoredCandidateAccount) => StoredCandidateAccount
  ) => {
    setStore((prev) => {
      if (!prev.activeEmail || !prev.accounts[prev.activeEmail]) return prev;
      return {
        ...prev,
        accounts: {
          ...prev.accounts,
          [prev.activeEmail]: updater(prev.accounts[prev.activeEmail]),
        },
      };
    });
  };

  const login: AppContextValue['login'] = ({ email: rawEmail, password, name, rememberMe = false, isOAuth = false }) => {
    const email = rawEmail.trim().toLowerCase();
    const existing = store.accounts[email];

    if (!isOAuth) {
      if (!existing) {
        return {
          ok: false,
          error: 'No saved account found for this email. Please Sign Up first to create your credentials.',
        };
      }
      if (existing.password && existing.password !== password) {
        return {
          ok: false,
          error: 'Incorrect password for this account. Try again or use Forgot password.',
        };
      }
    }

    const resolvedName =
      existing?.user.name ||
      name?.trim() ||
      email
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    try {
      window.sessionStorage.setItem(TAB_AUTH_KEY, '1');
    } catch {
      // ignore sessionStorage error
    }

    setStore((prev) => {
      const prevAccount = prev.accounts[email];
      if (prevAccount) {
        return {
          ...prev,
          activeEmail: email,
          rememberMe: Boolean(rememberMe),
          rememberedEmail: rememberMe ? email : prev.rememberedEmail ?? null,
          accounts: {
            ...prev.accounts,
            [email]: {
              ...prevAccount,
              password: prevAccount.password ?? password,
              user: { ...prevAccount.user, emailVerified: true, isFirstLogin: false },
            },
          },
        };
      }
      const newAccount: StoredCandidateAccount = {
        user: {
          id: `usr-${Date.now()}`,
          name: resolvedName,
          email,
          emailVerified: true,
          isFirstLogin: true,
        },
        password,
        profile: DEFAULT_CANDIDATE_PROFILE(resolvedName, email),
        interviews: [],
        reports: [],
        notifications: [],
        settings: INITIAL_SETTINGS,
      };
      return {
        activeEmail: email,
        rememberMe: Boolean(rememberMe),
        rememberedEmail: rememberMe ? email : prev.rememberedEmail ?? null,
        accounts: { ...prev.accounts, [email]: newAccount },
      };
    });

    pushToast(
      existing ? `Signed in as ${resolvedName}` : `Welcome, ${resolvedName}!`,
      rememberMe ? 'Remember me enabled for future visits.' : 'Session active for this visit.',
      'success'
    );
    return { ok: true };
  };

  const signup: AppContextValue['signup'] = ({ name, email: rawEmail, password, rememberMe = false }) => {
    const email = rawEmail.trim().toLowerCase();
    const cleanName = name.trim();
    if (store.accounts[email]) {
      return {
        ok: false,
        error: 'An account with this email already exists. Please Log in instead.',
      };
    }

    const newAccount: StoredCandidateAccount = {
      user: {
        id: `usr-${Date.now()}`,
        name: cleanName,
        email,
        emailVerified: true,
        isFirstLogin: true,
      },
      password,
      profile: DEFAULT_CANDIDATE_PROFILE(cleanName, email),
      interviews: [],
      reports: [],
      notifications: [],
      settings: INITIAL_SETTINGS,
    };

    try {
      window.sessionStorage.setItem(TAB_AUTH_KEY, '1');
    } catch {
      // ignore sessionStorage error
    }

    setStore((prev) => ({
      activeEmail: email,
      rememberMe: Boolean(rememberMe),
      rememberedEmail: rememberMe ? email : prev.rememberedEmail ?? null,
      accounts: {
        ...prev.accounts,
        [email]: newAccount,
      },
    }));
    return { ok: true };
  };

  const resetAccountPassword: AppContextValue['resetAccountPassword'] = (rawEmail, newPassword) => {
    const email = rawEmail.trim().toLowerCase();
    if (!store.accounts[email]) {
      return { ok: false, error: 'No registered account found for that email address.' };
    }
    setStore((prev) => ({
      ...prev,
      accounts: {
        ...prev.accounts,
        [email]: {
          ...prev.accounts[email],
          password: newPassword,
        },
      },
    }));
    return { ok: true };
  };

  const getSavedPasswordForQuickFill = (rawEmail: string) => {
    const email = rawEmail.trim().toLowerCase();
    return store.accounts[email]?.password;
  };

  const verifyEmail = () => {
    updateActiveAccount((acc) => ({
      ...acc,
      user: { ...acc.user, emailVerified: true },
    }));
    pushToast(
      'Email verified!',
      'Account credentials & records saved securely.',
      'success'
    );
  };

  const logout = () => {
    try {
      window.sessionStorage.removeItem(TAB_AUTH_KEY);
    } catch {
      // ignore
    }
    setStore((prev) => ({ ...prev, activeEmail: null, rememberMe: false }));
    pushToast('Signed out', 'Your credentials and history remain saved.', 'info');
  };

  const updateCandidateProfile = (patch: Partial<CandidateProfileData>) => {
    updateActiveAccount((acc) => ({
      ...acc,
      profile: { ...acc.profile, ...patch },
      user: {
        ...acc.user,
        name: patch.name ?? acc.user.name,
        email: patch.email ?? acc.user.email,
      },
    }));
    pushToast('Profile saved', 'Your candidate profile details are updated.', 'success');
  };

  const updateSettings = (patch: Partial<UserSettings>) => {
    updateActiveAccount((acc) => ({
      ...acc,
      settings: { ...acc.settings, ...patch },
    }));
    pushToast('Settings updated', 'Your preferences have been saved.', 'success');
  };

  const createPracticeInterview = (input: PracticeSetupInput): Interview => {
    const resolvedMode: AssessmentMode =
      input.assessmentMode ?? (input.includeCoding ? 'interview_plus_coding' : 'interview_only');
    const newInterview: Interview = {
      id: `mock-${Date.now().toString().slice(-6)}`,
      companyName: input.companyName.trim() || 'General Tech',
      jobTitle: input.roleTitle.trim() || `${input.interviewType} Role`,
      requiredSkills: input.skills.length > 0 ? input.skills : [input.interviewType],
      candidateName: candidateProfile.name,
      candidateEmail: candidateProfile.email,
      interviewType: input.interviewType,
      experienceLevel: input.experienceLevel,
      difficulty: input.difficulty,
      durationMinutes: input.durationMinutes,
      scheduledAt: new Date().toISOString(),
      status: 'In Progress',
      assessmentMode: resolvedMode,
      resumeFileName: input.resumeFileName || (resolvedMode === 'interview_plus_coding' ? candidateProfile.resumeFileName : undefined),
      resumeText: input.resumeText || (resolvedMode === 'interview_plus_coding' ? candidateProfile.resumeText : undefined),
      resumeParsed: input.resumeParsed || (resolvedMode === 'interview_plus_coding' ? candidateProfile.resumeParsed : undefined),
      codingConfig:
        resolvedMode === 'interview_plus_coding'
          ? (() => {
              const companyTier = resolveCompanyTier(input.companyName);
              const isFresher = input.experienceLevel === 'Fresher (0-1 yrs)';
              const isJunior = input.experienceLevel === 'Junior (1-2 yrs)';
              const isSeniorOrLead =
                input.experienceLevel === 'Senior (5+ yrs)' ||
                input.experienceLevel === 'Staff / Lead (8+ yrs)';

              const codedDiff =
                input.difficulty === 'Beginner'
                  ? ('Easy' as const)
                  : isFresher && !isSeniorOrLead && input.difficulty !== 'Expert'
                  ? input.difficulty === 'Advanced'
                    ? ('Medium' as const)
                    : ('Easy' as const)
                  : input.difficulty === 'Advanced' || input.difficulty === 'Expert' || isSeniorOrLead
                  ? ('Hard' as const)
                  : ('Medium' as const);

              const calibratedTopic =
                codedDiff === 'Hard'
                  ? 'Advanced DSA'
                  : companyTier === 'service_it' && (isFresher || isJunior)
                  ? 'Arrays & Hashing'
                  : companyTier === 'product_big_tech' && isFresher
                  ? 'Trees & Graphs'
                  : companyTier === 'fintech'
                  ? 'Sliding Window & Rate Limiting'
                  : input.roleTitle || input.interviewType;

              const initialProblem = resolveCodingProblem({
                companyName: input.companyName,
                topic: calibratedTopic,
                difficulty: codedDiff,
                seenProblemIds: activeAccount?.seenCodingProblemIds ?? [],
                attemptSeed: Date.now(),
              });
              return {
                enabled: true,
                languages: candidateProfile.preferredLanguages.length
                  ? candidateProfile.preferredLanguages
                  : ['python', 'javascript'],
                difficulty: codedDiff,
                timeLimitMinutes: 30,
                problemId: initialProblem.id,
              };
            })()
          : undefined,
      attentionAlerts: [],
    };

    updateActiveAccount((acc) => ({
      ...acc,
      interviews: [newInterview, ...acc.interviews],
    }));
    return newInterview;
  };

  const updateInterview = (id: string, patch: Partial<Interview>) => {
    updateActiveAccount((acc) => ({
      ...acc,
      interviews: acc.interviews.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const saveAccommodations = (interviewId: string, accSettings: AccommodationSettings) => {
    updateActiveAccount((acc) => ({
      ...acc,
      interviews: acc.interviews.map((item) =>
        item.id === interviewId ? { ...item, accommodations: accSettings } : item
      ),
    }));
  };

  const completeInterviewSession = (
    interviewId: string,
    evaluations: QuestionEvaluation[],
    codingSummary?: CodingEvaluationSummary,
    attentionAlerts: AttentionAlert[] = [],
    terminationReason?: string
  ): CandidateReport => {
    const target = interviews.find((i) => i.id === interviewId) ?? interviews[0];
    const generatedReport = buildReportFromInterview(
      target,
      evaluations,
      codingSummary,
      attentionAlerts,
      terminationReason
    );

    const candNotif: AppNotification = {
      id: `notif-${Date.now()}`,
      title: terminationReason ? 'Interview Terminated (Proctoring)' : 'Mock Interview Report Ready',
      message: terminationReason
        ? `${target.companyName} (${target.jobTitle}) ended due to: ${terminationReason}`
        : `Your ${target.companyName} (${target.jobTitle}) report is ready — Score: ${generatedReport.overallScore}%.`,
      timestamp: 'Just now',
      read: false,
      link: `/candidate/reports/${generatedReport.id}`,
    };

    updateActiveAccount((acc) => ({
      ...acc,
      interviews: acc.interviews.map((i) =>
        i.id === interviewId
          ? {
              ...i,
              status: terminationReason
                ? 'Terminated'
                : target.assessmentMode === 'interview_plus_coding' && !codingSummary
                ? 'In Progress'
                : 'Completed',
              terminatedByProctoring: Boolean(terminationReason),
              terminationReason,
              attentionAlerts,
              reportId: generatedReport.id,
            }
          : i
      ),
      reports: [generatedReport, ...acc.reports.filter((r) => r.id !== generatedReport.id)],
      notifications: [candNotif, ...acc.notifications],
      usedInterviewQuestions: Array.from(
        new Set([
          ...(acc.usedInterviewQuestions ?? []),
          ...evaluations.map((e) => e.question.trim()).filter(Boolean),
        ])
      ).slice(-120),
    }));

    return generatedReport;
  };

  const attachCodingToReport = (
    interviewId: string,
    codingSummary: CodingEvaluationSummary
  ): CandidateReport | null => {
    let updatedReport: CandidateReport | null = null;
    updateActiveAccount((acc) => {
      const existing = acc.reports.find((r) => r.interviewId === interviewId);
      const interview = acc.interviews.find((i) => i.id === interviewId);
      if (existing) {
        const combinedOverall = Math.round(
          ((existing.technicalScore + existing.communicationScore + existing.problemSolvingScore) / 3) *
            0.7 +
            codingSummary.score * 0.3
        );
        updatedReport = {
          ...existing,
          codingScore: codingSummary.score,
          overallScore: combinedOverall,
          codingSummary,
        };
        return {
          ...acc,
          interviews: acc.interviews.map((i) =>
            i.id === interviewId ? { ...i, status: 'Completed', reportId: existing.id } : i
          ),
          reports: acc.reports.map((r) => (r.id === existing.id ? updatedReport! : r)),
        };
      } else if (interview) {
        const created = buildReportFromInterview(interview, [], codingSummary);
        updatedReport = created;
        return {
          ...acc,
          interviews: acc.interviews.map((i) =>
            i.id === interviewId ? { ...i, status: 'Completed', reportId: created.id } : i
          ),
          reports: [created, ...acc.reports],
        };
      }
      return acc;
    });
    return updatedReport;
  };

  const recordCodingSubmission = (sub: StandaloneCodingSubmission) => {
    updateActiveAccount((acc) => ({
      ...acc,
      codingSubmissions: [sub, ...(acc.codingSubmissions ?? [])],
      seenCodingProblemIds: Array.from(
        new Set([...(acc.seenCodingProblemIds ?? []), sub.problemId])
      ),
    }));
  };

  const markCodingProblemSeen = (problemId: string) => {
    if (!problemId) return;
    updateActiveAccount((acc) => {
      if ((acc.seenCodingProblemIds ?? []).includes(problemId)) return acc;
      return {
        ...acc,
        seenCodingProblemIds: [...(acc.seenCodingProblemIds ?? []), problemId],
      };
    });
  };

  const recordUsedInterviewQuestions = (questions: string[]) => {
    const cleaned = questions.map((q) => q.trim()).filter(Boolean);
    if (cleaned.length === 0) return;
    updateActiveAccount((acc) => ({
      ...acc,
      usedInterviewQuestions: Array.from(
        new Set([...(acc.usedInterviewQuestions ?? []), ...cleaned])
      ).slice(-150),
    }));
  };

  const markNotificationRead = (id: string) => {
    updateActiveAccount((acc) => ({
      ...acc,
      notifications: acc.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    updateActiveAccount((acc) => ({
      ...acc,
      notifications: acc.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const clearMyHistory = () => {
    updateActiveAccount((acc) => ({
      ...acc,
      interviews: [],
      reports: [],
      notifications: [],
      codingSubmissions: [],
      seenCodingProblemIds: [],
      usedInterviewQuestions: [],
    }));
    pushToast('History cleared', 'Your mock interviews and reports have been reset to 0.', 'info');
  };

  return (
    <AppContext.Provider
      value={{
        user,
        candidateProfile,
        interviews,
        reports,
        notifications,
        settings,
        codingSubmissions,
        seenCodingProblemIds,
        usedInterviewQuestions,
        savedCredentials,
        rememberedEmail: store.rememberedEmail ?? null,
        toasts,
        pushToast,
        dismissToast,
        login,
        signup,
        resetAccountPassword,
        getSavedPasswordForQuickFill,
        verifyEmail,
        logout,
        updateCandidateProfile,
        updateSettings,
        createPracticeInterview,
        updateInterview,
        saveAccommodations,
        completeInterviewSession,
        attachCodingToReport,
        recordCodingSubmission,
        markCodingProblemSeen,
        recordUsedInterviewQuestions,
        markNotificationRead,
        markAllNotificationsRead,
        clearMyHistory,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
