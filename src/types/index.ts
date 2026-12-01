export type InterviewStatus = 'Upcoming' | 'In Progress' | 'Completed' | 'Expired' | 'Terminated';

export type InterviewType =
  | 'Technical'
  | 'HR'
  | 'Behavioral'
  | 'Python'
  | 'Java'
  | 'SQL'
  | 'Full Stack Developer'
  | 'AI/ML'
  | 'Custom';

export type ExperienceLevel =
  | 'Fresher (0-1 yrs)'
  | 'Junior (1-2 yrs)'
  | 'Mid-Level (2-5 yrs)'
  | 'Senior (5+ yrs)'
  | 'Staff / Lead (8+ yrs)';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export type AssessmentMode = 'interview_only' | 'interview_plus_coding';

export interface ParsedResumeData {
  candidateName?: string;
  skills: string[];
  projects: string[];
  experienceItems: string[];
  internships?: string[];
  education: string[];
  highlights: string[];
}

export type CodingLanguage = 'python' | 'java' | 'c' | 'cpp' | 'javascript';

export type CodingDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface CompanyPreset {
  id: string;
  name: string;
  tagline: string;
  focusAreas: string[];
  sampleQuestionStyle: string;
}

export interface CandidateProfileData {
  name: string;
  email: string;
  title: string;
  avatarInitials: string;
  location: string;
  education: string;
  experienceYears: string;
  experienceSummary: string;
  skills: string[];
  preferredLanguages: CodingLanguage[];
  careerInterests: string[];
  resumeFileName: string;
  resumeUploadedAt: string;
  resumeText?: string;
  resumeParsed?: ParsedResumeData;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isFirstLogin: boolean;
}

export interface CodingTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  explanation?: string;
}

export interface CodingProblem {
  id: string;
  title: string;
  difficulty: CodingDifficulty;
  roleTag: string;
  timeLimitMinutes: number;
  description: string;
  constraints: string[];
  sampleInput: string;
  sampleOutput: string;
  starterCode: Record<CodingLanguage, string>;
  testCases: CodingTestCase[];
  expectedComplexity: {
    time: string;
    space: string;
  };
}

export interface CodingConfig {
  enabled: boolean;
  languages: CodingLanguage[];
  difficulty: CodingDifficulty;
  timeLimitMinutes: number;
  problemId: string;
}

export interface AccommodationSettings {
  extraTime25: boolean;
  alwaysOnCaptions: boolean;
  textOnlyResponses: boolean;
  screenReaderOptimized: boolean;
  notes: string;
}

export interface AttentionAlert {
  id: string;
  timestamp: string;
  type:
    | 'Face Turned / Looking Away'
    | 'No Face Detected'
    | 'Possible Phone / Object Motion'
    | 'Tab Switch'
    | 'Multiple Faces'
    | 'Camera Disabled'
    | 'External Paste Detected'
    | 'Screen Share Stopped'
    | 'Full-Screen Exited';
  detail: string;
}

export interface PreloadedInterviewQuestion {
  id: string;
  text: string;
  type: 'Primary' | 'Follow-up';
  focusTopic: string;
}

export interface Interview {
  id: string;
  companyName: string;
  jobTitle: string;
  requiredSkills: string[];
  candidateName: string;
  candidateEmail: string;
  interviewType: InterviewType;
  experienceLevel: ExperienceLevel;
  customExperienceDetail?: string;
  difficulty: DifficultyLevel;
  durationMinutes: 15 | 30 | 45 | 60;
  scheduledAt: string;
  status: InterviewStatus;
  assessmentMode: AssessmentMode;
  resumeFileName?: string;
  resumeText?: string;
  resumeParsed?: ParsedResumeData;
  preloadedQuestions?: PreloadedInterviewQuestion[];
  llmEngineLabel?: string;
  deviceVerified?: boolean;
  terminatedByProctoring?: boolean;
  terminationReason?: string;
  codingConfig?: CodingConfig;
  accommodations?: AccommodationSettings;
  attentionAlerts?: AttentionAlert[];
  reportId?: string;
}

export interface EvaluationCategoryScore {
  category:
    | 'Technical knowledge'
    | 'Problem-solving ability'
    | 'Communication skills'
    | 'Confidence and clarity'
    | 'Logical thinking'
    | 'Relevance of answers'
    | 'Role-specific knowledge'
    | 'Practical understanding';
  score: number;
  evidence: string;
}

export interface QuestionEvaluation {
  id: string;
  question: string;
  questionType: 'Primary' | 'Follow-up';
  candidateAnswer: string;
  aiFeedback: string;
  score: number;
  skipped?: boolean;
  conceptsCovered: string[];
  missingConcepts: string[];
}

export interface CodingEvaluationSummary {
  problemTitle: string;
  language: CodingLanguage;
  submittedCode: string;
  score: number;
  visiblePassed: number;
  visibleTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  timeComplexity: string;
  spaceComplexity: string;
  codeQualityFeedback: string;
  aiSuggestions: string[];
}

export interface StandaloneCodingSubmission {
  id: string;
  problemId: string;
  problemTitle: string;
  companyName: string;
  topic: string;
  difficulty: CodingDifficulty;
  language: CodingLanguage;
  submittedCode: string;
  score: number;
  verdict?: 'Accepted' | 'Wrong Answer' | 'Compile Error' | 'Runtime Error';
  runtimeMs?: number;
  memoryMb?: number;
  acceptanceRate?: number;
  problemAcceptanceRate?: number;
  visiblePassed: number;
  visibleTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  timeTakenSecs: number;
  submittedEarly: boolean;
  terminatedByProctoring?: boolean;
  terminationReason?: string;
  submittedAt: string;
}

export interface CandidateReport {
  id: string;
  interviewId: string;
  candidateName: string;
  candidateEmail: string;
  companyName: string;
  jobTitle: string;
  interviewType: InterviewType;
  experienceLevel: ExperienceLevel;
  interviewDate: string;
  durationMinutes: number;
  overallScore: number;
  technicalScore: number;
  communicationScore: number;
  problemSolvingScore: number;
  codingScore: number | null;
  categories: EvaluationCategoryScore[];
  questions: QuestionEvaluation[];
  strengths: string[];
  weaknesses: string[];
  missingConcepts: string[];
  improvementSuggestions: string[];
  recommendedTopics: {
    topic: string;
    reason: string;
    priority: 'High' | 'Medium' | 'Low';
    estimatedHours: number;
  }[];
  aiSummary: string;
  codingSummary?: CodingEvaluationSummary;
  attentionAlerts?: AttentionAlert[];
  terminatedByProctoring?: boolean;
  terminationReason?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  link?: string;
}

export interface UserSettings {
  interviewReminders: boolean;
  voiceAutoPlay: boolean;
  voiceRate: number;
  recordingConsent: boolean;
  dataRetentionDays: 30 | 90 | 180 | 365;
  highContrastCaptions: boolean;
}
