import type {
  CandidateProfileData,
  CodingProblem,
  CompanyPreset,
  ExperienceLevel,
  InterviewType,
  UserSettings,
} from '../types';

export const EXPERIENCE_LEVELS: {
  id: ExperienceLevel;
  label: string;
  description: string;
  defaultDifficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
}[] = [
  {
    id: 'Fresher (0-1 yrs)',
    label: 'Fresher (0–1 yrs)',
    description: 'Core fundamentals, academic projects, clean coding basics',
    defaultDifficulty: 'Beginner',
  },
  {
    id: 'Junior (1-2 yrs)',
    label: 'Junior (1–2 yrs)',
    description: 'Practical APIs, debugging, data structures & feature ownership',
    defaultDifficulty: 'Intermediate',
  },
  {
    id: 'Mid-Level (2-5 yrs)',
    label: 'Mid-Level (2–5 yrs)',
    description: 'Production reliability, caching, concurrency & tradeoffs',
    defaultDifficulty: 'Intermediate',
  },
  {
    id: 'Senior (5+ yrs)',
    label: 'Senior (5+ yrs)',
    description: 'Distributed scale, architecture design & incident leadership',
    defaultDifficulty: 'Advanced',
  },
  {
    id: 'Staff / Lead (8+ yrs)',
    label: 'Staff / Lead (8+ yrs)',
    description: 'Org-wide systems strategy, multi-region resilience & mentoring',
    defaultDifficulty: 'Expert',
  },
];

export const COMPANY_PRESETS: CompanyPreset[] = [
  {
    id: 'google',
    name: 'Google',
    tagline: 'Scale, clean algorithms & distributed reliability',
    focusAreas: ['Algorithmic Efficiency', 'Systems Tradeoffs', 'Latency SLOs', 'Clean Code'],
    sampleQuestionStyle: 'Probes problem-solving clarity, edge cases, and scaling rigor matched to your experience level.',
  },
  {
    id: 'amazon',
    name: 'Amazon',
    tagline: 'Customer obsession, ownership & AWS-scale design',
    focusAreas: ['Leadership Principles', 'High Availability', 'Operational Ownership', 'Dive Deep'],
    sampleQuestionStyle: 'Combines behavioral Leadership Principles with practical engineering ownership.',
  },
  {
    id: 'microsoft',
    name: 'Microsoft',
    tagline: 'Enterprise architecture, collaboration & reliability',
    focusAreas: ['Maintainable APIs', 'Debugging Rigor', 'Growth Mindset', 'Cross-team Impact'],
    sampleQuestionStyle: 'Focuses on structured engineering design, debugging workflows, and collaboration.',
  },
  {
    id: 'meta',
    name: 'Meta',
    tagline: 'Product velocity, real-time feeds & high throughput',
    focusAreas: ['Real-time Systems', 'Caching', 'Frontend Performance', 'Execution Speed'],
    sampleQuestionStyle: 'Explores iteration tradeoffs, caching invalidation, and UI/API responsiveness.',
  },
  {
    id: 'stripe',
    name: 'Stripe',
    tagline: 'API ergonomics, idempotency & financial correctness',
    focusAreas: ['Idempotency', 'API Contracts', 'Developer Experience', 'Data Consistency'],
    sampleQuestionStyle: 'Tests transactional precision, retry safety, and clean error handling.',
  },
  {
    id: 'netflix',
    name: 'Netflix',
    tagline: 'Resilience, streaming scale & high-autonomy engineering',
    focusAreas: ['Fault Tolerance', 'Microservices', 'Observability', 'Candid Ownership'],
    sampleQuestionStyle: 'Evaluates graceful degradation, timeouts, and autonomous decision-making.',
  },
  {
    id: 'flipkart',
    name: 'Flipkart',
    tagline: 'Flash-sale concurrency, inventory & low-latency commerce',
    focusAreas: ['Peak Traffic', 'Inventory Consistency', 'Caching', 'Scalable APIs'],
    sampleQuestionStyle: 'Targets high-concurrency bottlenecks, caching, and order consistency.',
  },
  {
    id: 'startup',
    name: 'High-Growth AI Startup',
    tagline: '0-to-1 product shipping, pragmatic architecture & AI fluency',
    focusAreas: ['Full-Stack Ownership', 'LLM Integration', 'Rapid Prototyping', 'Pragmatism'],
    sampleQuestionStyle: 'Focuses on end-to-end shipping speed and pragmatic engineering tradeoffs.',
  },
];

export const ROLE_PRESETS: { label: string; type: InterviewType; defaultSkills: string[] }[] = [
  { label: 'Full Stack Developer', type: 'Full Stack Developer', defaultSkills: ['React', 'TypeScript', 'Python / Node.js', 'SQL', 'REST APIs'] },
  { label: 'Backend Python Engineer', type: 'Python', defaultSkills: ['Python', 'FastAPI / Django', 'SQL', 'Caching', 'Testing'] },
  { label: 'Java Distributed Engineer', type: 'Java', defaultSkills: ['Java', 'Spring Boot', 'Concurrency', 'SQL', 'Microservices'] },
  { label: 'Data & SQL Engineer', type: 'SQL', defaultSkills: ['SQL', 'PostgreSQL', 'Indexing', 'Data Modeling', 'ETL'] },
  { label: 'AI / ML Engineer', type: 'AI/ML', defaultSkills: ['Python', 'ML Fundamentals', 'RAG / LLMs', 'Evaluation', 'APIs'] },
  { label: 'Technical Architecture', type: 'Technical', defaultSkills: ['System Design', 'Caching', 'Rate Limiting', 'Observability'] },
  { label: 'Behavioral & Leadership', type: 'Behavioral', defaultSkills: ['Ownership', 'Conflict Resolution', 'Teamwork', 'Delivery'] },
  { label: 'HR & Culture Fit', type: 'HR', defaultSkills: ['Communication', 'Adaptability', 'Career Goals', 'Collaboration'] },
];

export const DEFAULT_CANDIDATE_PROFILE = (name: string, email: string): CandidateProfileData => {
  const initials =
    name
      .split(' ')
      .filter(Boolean)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CN';
  return {
    name,
    email,
    title: 'Software Engineer Candidate',
    avatarInitials: initials,
    location: 'Remote / Flexible',
    education: '',
    experienceYears: '0–1 years (Fresher)',
    experienceSummary: '',
    skills: ['Python', 'JavaScript', 'SQL', 'Data Structures'],
    preferredLanguages: ['python', 'javascript'],
    careerInterests: ['Full Stack Engineering', 'Backend Systems'],
    resumeFileName: '',
    resumeUploadedAt: '',
  };
};

export const INITIAL_SETTINGS: UserSettings = {
  interviewReminders: true,
  voiceAutoPlay: true,
  voiceRate: 1.0,
  recordingConsent: false,
  dataRetentionDays: 90,
  highContrastCaptions: false,
};

function buildThirteenHiddenCases(prefix: string, labels: string[]): {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: true;
}[] {
  return Array.from({ length: 13 }, (_, idx) => ({
    id: `${prefix}-h-${idx + 1}`,
    input: `Hidden Test Case #${idx + 3}: ${labels[idx % labels.length]}`,
    expectedOutput: 'Deterministic verification passed (hidden output)',
    isHidden: true as const,
  }));
}

export const CODING_TOPIC_PRESETS: string[] = [
  'Advanced DSA',
  'Arrays & Hashing',
  'Sliding Window & Rate Limiting',
  'Strings & Stack',
  'Dynamic Programming',
  'Trees & Graphs',
  'Intervals & Greedy',
  'AI / RAG Chunking',
  'SQL & Data Processing',
];

export const CODING_PROBLEMS: CodingProblem[] = [
  {
    id: 'prob-rate-limiter',
    title: 'Sliding Window API Rate Limiter',
    difficulty: 'Medium',
    roleTag: 'Sliding Window & Rate Limiting',
    timeLimitMinutes: 30,
    description:
      'Given an array of request timestamps (in milliseconds, sorted non-decreasing) and a maximum quota `k` allowed within any rolling `windowMs` millisecond window, return an array of booleans where `true` indicates the request is allowed and `false` indicates it should be throttled.',
    constraints: [
      '1 <= timestamps.length <= 10^5',
      '0 <= timestamps[i] <= 10^9 (sorted non-decreasing)',
      '1 <= k <= 10^4',
      '1 <= windowMs <= 10^7',
    ],
    sampleInput: 'timestamps = [100, 200, 300, 350, 1200], k = 2, windowMs = 500',
    sampleOutput: '[true, true, false, false, true]',
    expectedComplexity: { time: 'O(n)', space: 'O(k)' },
    starterCode: {
      python: `def allow_requests(timestamps: list[int], k: int, window_ms: int) -> list[bool]:\n    # Write your solution here\n    pass\n`,
      javascript: `function allowRequests(timestamps, k, windowMs) {\n  // Write your solution here\n  return [];\n}\n`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static boolean[] allowRequests(int[] timestamps, int k, int windowMs) {\n        // Write your solution here\n        return new boolean[0];\n    }\n}\n`,
      cpp: `#include <vector>\nusing namespace std;\n\nvector<bool> allowRequests(const vector<int>& timestamps, int k, int windowMs) {\n    // Write your solution here\n    return {};\n}\n`,
      c: `#include <stdbool.h>\n\nbool* allowRequests(const int* timestamps, int n, int k, int windowMs) {\n    // Write your solution here\n    return NULL;\n}\n`,
    },
    testCases: [
      { id: 'tc-v1', input: 'timestamps=[100,200,300,350,1200], k=2, windowMs=500', expectedOutput: '[true, true, false, false, true]', isHidden: false },
      { id: 'tc-v2', input: 'timestamps=[0,500,1000], k=1, windowMs=500', expectedOutput: '[true, true, true]', isHidden: false },
      ...buildThirteenHiddenCases('tc', [
        'Single element minimal array',
        'All identical timestamps burst',
        'Exact boundary ts - prev == windowMs',
        'Quota k = 1 strict spacing',
        'Large window covering full stream',
        'Alternating bursts and quiet periods',
        'Strictly increasing sparse timestamps',
        'Zero timestamp edge case',
        'Max timestamp 10^9 boundary',
        'Quota exceeding array length',
        'Back-to-back duplicate surges',
        'High-throughput n=100,000 O(n) latency guard',
        'Randomized monotonic stream stress test',
      ]),
    ],
  },
  {
    id: 'prob-top-k-logs',
    title: 'Top-K Frequent Error Signatures',
    difficulty: 'Easy',
    roleTag: 'Arrays & Hashing',
    timeLimitMinutes: 30,
    description:
      'Given a list of normalized service error codes `errors` and an integer `k`, return the `k` most frequent error codes sorted by descending frequency (break ties lexicographically ascending).',
    constraints: ['1 <= errors.length <= 10^5', '1 <= k <= unique(errors)'],
    sampleInput: 'errors = ["ERR_500", "ERR_TIMEOUT", "ERR_500", "ERR_AUTH", "ERR_TIMEOUT", "ERR_500"], k = 2',
    sampleOutput: '["ERR_500", "ERR_TIMEOUT"]',
    expectedComplexity: { time: 'O(n log k)', space: 'O(n)' },
    starterCode: {
      python: `def top_k_errors(errors: list[str], k: int) -> list[str]:\n    # Write your solution here\n    pass\n`,
      javascript: `function topKErrors(errors, k) {\n  // Write your solution here\n  return [];\n}\n`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static List<String> topKErrors(String[] errors, int k) {\n        // Write your solution here\n        return new ArrayList<>();\n    }\n}\n`,
      cpp: `#include <vector>\n#include <string>\nusing namespace std;\n\nvector<string> topKErrors(const vector<string>& errors, int k) {\n    // Write your solution here\n    return {};\n}\n`,
      c: `#include <stdio.h>\n\nvoid topKErrors(const char** errors, int n, int k) {\n    // Write your solution here\n}\n`,
    },
    testCases: [
      { id: 'tk-v1', input: 'errors=["ERR_500","ERR_TIMEOUT","ERR_500","ERR_AUTH","ERR_TIMEOUT","ERR_500"], k=2', expectedOutput: '["ERR_500", "ERR_TIMEOUT"]', isHidden: false },
      { id: 'tk-v2', input: 'errors=["E2","E1","E3"], k=2', expectedOutput: '["E1", "E2"]', isHidden: false },
      ...buildThirteenHiddenCases('tk', [
        'Single distinct error repeated',
        'Exact frequency tie across 5 codes',
        'k equals total unique count',
        'k equals 1 single winner',
        'Case-sensitive lexicographical tie-break',
        'Numeric suffix ordering tie-break',
        'Highly skewed distribution (99% one code)',
        'All unique single-occurrence stream',
        'Mixed prefix similarity cluster',
        'Large alphabet signature keys',
        'Pre-sorted vs reversed frequency input',
        'High-volume n=100,000 log stress test',
        'Randomized multi-tie benchmark',
      ]),
    ],
  },
];

export const LEARNING_CATALOG = [
  {
    id: 'learn-1',
    title: 'Zero-Downtime PostgreSQL Migrations & Lock Management',
    category: 'SQL & Databases',
    duration: '3.5 hrs',
    level: 'Advanced',
    description: 'Master CONCURRENTLY index creation, two-phase constraint validation, and lock_timeout guardrails.',
    practiceType: 'SQL' as InterviewType,
  },
  {
    id: 'learn-2',
    title: 'Distributed Rate Limiting & Sliding Window Patterns',
    category: 'System Design',
    duration: '2.5 hrs',
    level: 'Intermediate',
    description: 'Compare token bucket, leaky bucket, and Redis Lua sliding-window counters at scale.',
    practiceType: 'Full Stack Developer' as InterviewType,
  },
  {
    id: 'learn-3',
    title: 'Async Python & FastAPI Concurrency Internals',
    category: 'Python Backend',
    duration: '3 hrs',
    level: 'Intermediate',
    description: 'Avoid event-loop starvation, tune AnyIO threadpools, and handle graceful shutdowns.',
    practiceType: 'Python' as InterviewType,
  },
  {
    id: 'learn-4',
    title: 'Evaluating LLM & RAG Systems in Production',
    category: 'AI / ML',
    duration: '4 hrs',
    level: 'Advanced',
    description: 'Build golden datasets, measure Recall@K, hallucination rates, and p95 inference SLOs.',
    practiceType: 'AI/ML' as InterviewType,
  },
  {
    id: 'learn-5',
    title: 'Executive STAR Storytelling for Technical Interviews',
    category: 'Behavioral & HR',
    duration: '1.5 hrs',
    level: 'All Levels',
    description: 'Structure conflict resolution, ownership, and postmortem stories with measurable impact.',
    practiceType: 'Behavioral' as InterviewType,
  },
];

