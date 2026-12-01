import type { Interview, ParsedResumeData, QuestionEvaluation } from '../types';
import {
  deriveQuestionTopic,
  getCompanyIntelSync,
  getGlobalAskedHashes,
  type AdaptiveQuestionDecision,
  type GeneratedQuestionPlan,
} from './aiSimulator';

export type LlmProvider = 'gemini' | 'openai';

export interface LlmStatus {
  configured: boolean;
  provider: LlmProvider | null;
  model: string;
  hasGemini?: boolean;
  hasOpenai?: boolean;
}

export async function getLlmStatus(): Promise<LlmStatus> {
  try {
    const resp = await fetch('/api/llm/status');
    if (!resp.ok) return { configured: false, provider: null, model: '' };
    const data = (await resp.json()) as Partial<LlmStatus>;
    return {
      configured: Boolean(data.configured),
      provider: data.provider === 'gemini' || data.provider === 'openai' ? data.provider : null,
      model: data.model || '',
      hasGemini: Boolean(data.hasGemini),
      hasOpenai: Boolean(data.hasOpenai),
    };
  } catch {
    return { configured: false, provider: null, model: '' };
  }
}

export async function saveLlmConfig(params: {
  provider: LlmProvider;
  apiKey: string;
  model?: string;
}): Promise<{ ok: boolean; provider?: LlmProvider; model?: string; message?: string; error?: string }> {
  try {
    const resp = await fetch('/api/llm/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      provider?: LlmProvider;
      model?: string;
      message?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || `HTTP ${resp.status}` };
    }
    return { ok: true, provider: data.provider, model: data.model, message: data.message };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to connect AI provider configuration.',
    };
  }
}

export async function clearLlmConfig(): Promise<void> {
  try {
    await fetch('/api/llm/config', { method: 'DELETE' });
  } catch {
    // Ignore if backend unavailable
  }
}

export interface ResumeAiExtractionResult {
  ok: boolean;
  configured: boolean;
  text: string;
  structured?: ParsedResumeData;
  error?: string;
}

export async function uploadAndExtractResumeForAi(
  file: File,
  fallbackText: string
): Promise<ResumeAiExtractionResult> {
  try {
    if (file.size > 5_500_000) {
      return {
        ok: Boolean(fallbackText.trim()),
        configured: true,
        text: fallbackText,
        error: 'File exceeds 5.5 MB inline limit.',
      };
    }
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';

    const resp = await fetch('/api/llm/extract-resume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: isPdf ? 'application/pdf' : file.type || 'text/plain',
        base64,
        fallbackText,
      }),
    });
    if (!resp.ok) {
      return { ok: Boolean(fallbackText.trim()), configured: true, text: fallbackText };
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      configured?: boolean;
      text?: string;
      structured?: ParsedResumeData;
      error?: string;
    };
    const resolvedText =
      data.ok && data.text && data.text.trim().length > 20 ? data.text.trim() : isPdf ? '' : fallbackText;
    return {
      ok: Boolean(data.ok && resolvedText),
      configured: data.configured ?? true,
      text: resolvedText,
      structured: data.structured,
      error: data.error,
    };
  } catch (err) {
    return {
      ok: Boolean(fallbackText.trim()),
      configured: true,
      text: fallbackText,
      error: err instanceof Error ? err.message : 'Upload failed',
    };
  }
}

export async function fetchLlmInterviewQuestions(
  interview: Interview,
  excludeQuestions: string[],
  timeoutMs = 18_000
): Promise<{ questions: GeneratedQuestionPlan[]; configured?: boolean; error?: string } | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const intel = getCompanyIntelSync(interview.companyName);
    const resp = await fetch('/api/llm/generate-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assessmentMode: interview.assessmentMode,
        companyName: interview.companyName,
        companyStyleHint: `${intel.pyqFocus} — ${intel.summary}`,
        roleTitle: interview.jobTitle,
        interviewType: interview.interviewType,
        experienceLevel: interview.experienceLevel,
        difficulty: interview.difficulty,
        durationMinutes: interview.durationMinutes,
        skills: interview.requiredSkills,
        resumeFileName: interview.resumeFileName || '',
        resumeText: interview.resumeText || '',
        resumeParsed: interview.resumeParsed,
        count: 14,
        randomSeed: Date.now() + Math.floor(Math.random() * 100000),
        excludeHashes: getGlobalAskedHashes(),
        excludeQuestions: excludeQuestions.slice(-45),
      }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      ok?: boolean;
      configured?: boolean;
      error?: string;
      questions?: GeneratedQuestionPlan[];
    };
    if (!data.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
      return { questions: [], configured: data.configured, error: data.error };
    }
    return {
      configured: data.configured ?? true,
      questions: data.questions.map((q) => ({
        ...q,
        focusTopic: deriveQuestionTopic(q.text, q.focusTopic),
      })),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchLlmAdaptiveNextQuestion(params: {
  interview: Interview;
  lastEval?: QuestionEvaluation;
  conversationHistory?: Array<{ question: string; answer: string }>;
  consecutiveFollowUps?: number;
  currentTopic?: string;
  askedQuestions: string[];
  timeoutMs?: number;
}): Promise<{ decision: AdaptiveQuestionDecision } | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), params.timeoutMs ?? 12_000);
  try {
    const intel = getCompanyIntelSync(params.interview.companyName);
    const resp = await fetch('/api/llm/next-question', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assessmentMode: params.interview.assessmentMode,
        companyName: params.interview.companyName,
        companyStyleHint: intel.pyqFocus,
        roleTitle: params.interview.jobTitle,
        experienceLevel: params.interview.experienceLevel,
        difficulty: params.interview.difficulty,
        skills: params.interview.requiredSkills,
        resumeFileName: params.interview.resumeFileName || '',
        resumeText: params.interview.resumeText || '',
        resumeParsed: params.interview.resumeParsed,
        conversationHistory: params.conversationHistory?.slice(-6) || [],
        previousQuestion: params.lastEval?.question || '',
        candidateAnswer: params.lastEval?.candidateAnswer || '',
        skipped: Boolean(params.lastEval?.skipped),
        consecutiveFollowUps: params.consecutiveFollowUps ?? 0,
        currentTopic: params.currentTopic || '',
        askedQuestions: params.askedQuestions.slice(-35),
      }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      ok?: boolean;
      question?: AdaptiveQuestionDecision;
    };
    if (!data.ok || !data.question?.text) return null;
    const syncedTopic = deriveQuestionTopic(
      data.question.rawQuestion || data.question.text,
      data.question.focusTopic
    );
    return {
      decision: {
        ...data.question,
        focusTopic: syncedTopic,
        interviewerFocus:
          data.question.type === 'Follow-up'
            ? `Following up on ${syncedTopic}`
            : `Exploring ${syncedTopic}`,
      },
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface LlmCodeReviewResult {
  codeQualityFeedback: string;
  aiSuggestions: string[];
  followUpQuestion?: string;
}

export async function fetchLlmCodeReview(params: {
  companyName: string;
  experienceLevel: string;
  problemTitle: string;
  problemDescription: string;
  expectedTime: string;
  expectedSpace: string;
  language: string;
  submittedCode: string;
  score: number;
  verdict: string;
  visiblePassed: number;
  visibleTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  timeoutMs?: number;
}): Promise<LlmCodeReviewResult | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), params.timeoutMs ?? 5500);
  try {
    const resp = await fetch('/api/llm/evaluate-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      ok?: boolean;
      review?: LlmCodeReviewResult;
    };
    if (!data.ok || !data.review?.codeQualityFeedback) return null;
    return data.review;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
