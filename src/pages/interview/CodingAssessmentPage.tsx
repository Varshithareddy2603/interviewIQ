import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Code2,
  Eye,
  FileText,
  Lock,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { useApp } from '../../context/AppContext';
import { CODING_TOPIC_PRESETS } from '../../data/mockData';
import type { CodingDifficulty, CodingLanguage, CodingProblem } from '../../types';
import {
  resolveCodingProblem,
  type SimulatedRunResult,
} from '../../utils/aiSimulator';
import { executeCodeInSandbox } from '../../utils/codeExecutionClient';
import { fetchLlmCodeReview } from '../../utils/llmQuestionClient';
import { mediaSession } from '../../utils/mediaSession';

const LANG_LABELS: Record<CodingLanguage, string> = {
  python: 'Python',
  javascript: 'JavaScript',
  java: 'Java',
  cpp: 'C++',
  c: 'C',
};

const LANG_EXT: Record<CodingLanguage, string> = {
  python: 'py',
  javascript: 'js',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
};

const QUESTION_SECONDS = 30 * 60; // Strict 30-minute limit per question
const MAX_CHANCES = 3;

const SWITCHER_COMPANIES = ['Google', 'Amazon', 'Zoho', 'Flipkart', 'Stripe', 'Microsoft', 'TCS', 'Infosys'];
const SWITCHER_DIFFICULTIES: CodingDifficulty[] = ['Easy', 'Medium', 'Hard'];

export function CodingAssessmentPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const isPracticeQuery = searchParams.get('practice') === '1';
  const problemParam = searchParams.get('problem');
  const companyParam = searchParams.get('company');
  const topicParam = searchParams.get('topic');
  const levelParam = searchParams.get('level') as CodingDifficulty | null;
  const langParam = searchParams.get('lang') as CodingLanguage | null;

  const {
    interviews,
    seenCodingProblemIds,
    codingSubmissions,
    attachCodingToReport,
    recordCodingSubmission,
    markCodingProblemSeen,
    pushToast,
  } = useApp();
  const navigate = useNavigate();

  const interview = interviews.find((i) => i.id === id);

  const isCodingAllowed =
    isPracticeQuery || (interview && interview.assessmentMode === 'interview_plus_coding');

  const initialCompany = companyParam || interview?.companyName || 'InterviewIQ';
  const initialTopic = topicParam || interview?.jobTitle || 'Arrays & Hashing';
  const initialDifficulty: CodingDifficulty | undefined =
    levelParam || interview?.codingConfig?.difficulty;

  const [activeCompany, setActiveCompany] = useState(initialCompany);
  const [activeTopic, setActiveTopic] = useState(initialTopic);
  const [activeDifficulty, setActiveDifficulty] = useState<CodingDifficulty | undefined>(
    initialDifficulty
  );
  const companyDisplay = activeCompany;
  const topicDisplay = activeTopic;

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [draftCompany, setDraftCompany] = useState(initialCompany);
  const [draftTopic, setDraftTopic] = useState(initialTopic);
  const [draftDifficulty, setDraftDifficulty] = useState<CodingDifficulty>(
    initialDifficulty || 'Medium'
  );

  const resolveProblemForConfig = useCallback(
    (
      cfg: {
        company: string;
        topic: string;
        difficulty?: CodingDifficulty;
        problemId?: string;
        extraSeenIds?: string[];
        seed?: number;
      }
    ): CodingProblem =>
      resolveCodingProblem({
        problemId: cfg.problemId,
        companyName: cfg.company,
        topic: cfg.topic,
        difficulty: cfg.difficulty,
        seenProblemIds: [...seenCodingProblemIds, ...(cfg.extraSeenIds || [])],
        attemptSeed: cfg.seed ?? Date.now(),
      }),
    [seenCodingProblemIds]
  );

  const pickFreshProblem = useCallback(
    (extraSeenIds: string[] = [], seed = Date.now()): CodingProblem =>
      resolveProblemForConfig({
        problemId: problemParam || interview?.codingConfig?.problemId,
        company: activeCompany,
        topic: activeTopic,
        difficulty: activeDifficulty,
        extraSeenIds,
        seed,
      }),
    [
      activeCompany,
      activeDifficulty,
      activeTopic,
      interview?.codingConfig?.problemId,
      problemParam,
      resolveProblemForConfig,
    ]
  );

  const [problem, setProblem] = useState<CodingProblem>(() =>
    resolveProblemForConfig({
      problemId: problemParam || interview?.codingConfig?.problemId,
      company: initialCompany,
      topic: initialTopic,
      difficulty: initialDifficulty,
      seed: Number(searchParams.get('seed')) || Date.now(),
    })
  );

  // Immediately record problem ID as seen when displayed so re-opening serves a new problem
  useEffect(() => {
    if (isCodingAllowed && problem.id) {
      markCodingProblemSeen(problem.id);
    }
  }, [isCodingAllowed, markCodingProblemSeen, problem.id]);

  const allowedLanguages: CodingLanguage[] =
    interview?.codingConfig?.languages?.length && !isPracticeQuery
      ? interview.codingConfig.languages
      : ['python', 'javascript', 'java', 'cpp', 'c'];

  const initialLang: CodingLanguage =
    langParam && allowedLanguages.includes(langParam)
      ? langParam
      : allowedLanguages[0] || 'python';

  const [language, setLanguage] = useState<CodingLanguage>(initialLang);
  const [code, setCode] = useState<string>(problem.starterCode[initialLang]);
  const [editorFontSize, setEditorFontSize] = useState<13 | 14 | 15>(14);
  const [customInput, setCustomInput] = useState('');
  const [useCustomCaseTab, setUseCustomCaseTab] = useState(false);

  const [leftTab, setLeftTab] = useState<'problem' | 'submission'>('problem');
  const [dockTab, setDockTab] = useState<'cases' | 'console'>('cases');
  const [selectedVisibleIdx, setSelectedVisibleIdx] = useState<number>(0);
  const [selectedResultIdx, setSelectedResultIdx] = useState<number>(0);
  const [showComplexityHint, setShowComplexityHint] = useState(false);

  const draftsRef = useRef<Record<string, string>>({});
  const runShortcutRef = useRef<() => void>(() => {});
  const submitShortcutRef = useRef<() => void>(() => {});
  const runSeqRef = useRef(0);

  const [execState, setExecState] = useState<
    'Idle' | 'Running in Isolated Sandbox...' | 'Completed'
  >('Idle');
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [runResult, setRunResult] = useState<SimulatedRunResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS);
  const [attemptHistory, setAttemptHistory] = useState<
    { attempt: number; verdict: SimulatedRunResult['verdict']; acc: number; timeStr: string }[]
  >([]);
  const [submittedInfo, setSubmittedInfo] = useState<{
    score: number;
    verdict: SimulatedRunResult['verdict'];
    isFinalLocked: boolean;
    attemptNumber: number;
    runtimeMs: number;
    memoryMb: number;
    runtimeBeatsPct: number;
    memoryBeatsPct: number;
    submissionAcceptanceRate: number;
    problemAcceptanceRate: number;
    timeTakenSecs: number;
    submittedEarly: boolean;
    visiblePassed: number;
    visibleTotal: number;
    hiddenPassed: number;
    hiddenTotal: number;
    firstFailedCase?: { input: string; expected: string; actual: string };
    terminatedReason?: string;
    codeQualityFeedback?: string;
    aiSuggestions?: string[];
    followUpQuestion?: string;
  } | null>(null);
  const isFinalLocked = Boolean(submittedInfo?.isFinalLocked);

  // Live Camera & Fair Proctoring State
  const [camReady, setCamReady] = useState<boolean>(() => mediaSession.isCamLive());
  const [camError, setCamError] = useState<string>('');
  const [camChecking, setCamChecking] = useState<boolean>(false);
  const [strikesUsed, setStrikesUsed] = useState(0);
  const [proctoringStatus, setProctoringStatus] = useState('Proctoring Ready ✓');
  const [proctorBanner, setProctorBanner] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const strikesRef = useRef(0);
  const lastStrikeAtRef = useRef(0);
  const lastNoticeAtRef = useRef(0);
  const missStreakRef = useRef(0);

  const codeRef = useRef(code);
  const langRef = useRef(language);
  const customInputRef = useRef(customInput);
  const secondsLeftRef = useRef(secondsLeft);
  const submittedRef = useRef(false);
  const problemRef = useRef(problem);

  useEffect(() => {
    codeRef.current = code;
  }, [code]);
  useEffect(() => {
    langRef.current = language;
  }, [language]);
  useEffect(() => {
    customInputRef.current = customInput;
  }, [customInput]);
  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);
  useEffect(() => {
    problemRef.current = problem;
  }, [problem]);

  const stopCameraSafe = useCallback(() => {
    mediaSession.stopAll();
    setCamReady(false);
  }, []);

  const enableCameraForCoding = useCallback(async () => {
    if (mediaSession.isCamLive()) {
      setCamReady(true);
      setCamError('');
      return;
    }
    setCamChecking(true);
    setCamError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      mediaSession.setCamStream(stream);
      setCamReady(true);
    } catch {
      setCamReady(false);
      setCamError('Camera permission is required to start the proctored coding assessment.');
    } finally {
      setCamChecking(false);
    }
  }, []);

  // Auto-connect webcam on mount if allowed by browser, else keep pre-flight gate active
  useEffect(() => {
    if (!isCodingAllowed) return;
    void enableCameraForCoding();
  }, [enableCameraForCoding, isCodingAllowed]);

  // Keep <video> bound to live webcam stream
  useEffect(() => {
    const camStream = mediaSession.getCamStream();
    if (camReady && videoRef.current && camStream) {
      if (videoRef.current.srcObject !== camStream) {
        videoRef.current.srcObject = camStream;
      }
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [camReady, leftTab]);

  const attemptCountRef = useRef(0);

  const finalizeAndRecord = useCallback(
    (opts: { autoExpired?: boolean; terminatedReason?: string; forceFinish?: boolean }) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      const reqSeq = ++runSeqRef.current;

      // Always clear stale results from previous runs/submissions immediately
      setRunResult(null);
      setSelectedResultIdx(0);
      setIsSubmitting(true);
      setExecState('Running in Isolated Sandbox...');
      setDockTab('console');

      const remainingAtSubmit = secondsLeftRef.current;
      const timeTakenSecs = Math.max(1, QUESTION_SECONDS - remainingAtSubmit);
      const submittedEarly = !opts.autoExpired && !opts.terminatedReason && remainingAtSubmit > 0;
      const activeLang = langRef.current;
      const currentCode = codeRef.current;
      const activeProblem = problemRef.current;
      const activeCustom = customInputRef.current;

      void (async () => {
        try {
          const res = await executeCodeInSandbox(
            activeProblem,
            activeLang,
            currentCode,
            activeCustom,
            true
          );
          if (reqSeq !== runSeqRef.current) return;

          const shouldLock = Boolean(
            opts.autoExpired ||
              opts.terminatedReason ||
              opts.forceFinish ||
              res.verdict === 'Accepted'
          );

          if (shouldLock) {
            stopCameraSafe();
          } else {
            // Keep session active so candidate can edit and resubmit on errors!
            submittedRef.current = false;
          }

          attemptCountRef.current += 1;
          const nextAttemptNo = attemptCountRef.current;
          const finalScore = opts.terminatedReason ? Math.min(res.score, 25) : res.score;
          setRunResult({ ...res, score: finalScore });
          setExecState('Completed');
          setDockTab('console');
          setLeftTab('submission');

          const visiblePassed = res.visibleResults.filter((r) => r.passed).length;
          const visibleTotal = res.visibleResults.length;
          const firstFailed = res.visibleResults.find((r) => !r.passed);
          const acceptancePct = res.submissionAcceptanceRate;
          const recordedVerdict: SimulatedRunResult['verdict'] = opts.terminatedReason
            ? 'Wrong Answer'
            : res.verdict;

          const llmReview = opts.terminatedReason
            ? null
            : await fetchLlmCodeReview({
                companyName: companyDisplay,
                experienceLevel: interview?.experienceLevel || 'Mid-Level (2-5 yrs)',
                problemTitle: activeProblem.title,
                problemDescription: activeProblem.description,
                expectedTime: activeProblem.expectedComplexity.time,
                expectedSpace: activeProblem.expectedComplexity.space,
                language: activeLang,
                submittedCode: currentCode,
                score: finalScore,
                verdict: recordedVerdict,
                visiblePassed,
                visibleTotal,
                hiddenPassed: res.hiddenPassed,
                hiddenTotal: res.hiddenTotal,
              });

          const fallbackFeedback = opts.terminatedReason
            ? `Terminated due to proctoring (${opts.terminatedReason}).`
            : finalScore >= 85
            ? `Strong ${LANG_LABELS[activeLang]} solution passing ${visiblePassed}/${visibleTotal} visible and ${res.hiddenPassed}/${res.hiddenTotal} hidden cases toward target ${activeProblem.expectedComplexity.time} time.`
            : finalScore > 0
            ? `Passed ${visiblePassed}/${visibleTotal} visible and ${res.hiddenPassed}/${res.hiddenTotal} hidden checks in ${LANG_LABELS[activeLang]}; check ${firstFailed ? 'boundary mismatch cases' : 'edge cases'} and complexity (${activeProblem.expectedComplexity.time}).`
            : 'Submission failed validation across initial testcases.';

          const finalFeedback = llmReview?.codeQualityFeedback || fallbackFeedback;
          const finalSuggestions = llmReview?.aiSuggestions?.length
            ? llmReview.aiSuggestions
            : [
                'Verify input bounds and empty collection guards before entering your main loop.',
                `Target complexity is ${activeProblem.expectedComplexity.time} time and ${activeProblem.expectedComplexity.space} space.`,
              ];
          const finalFollowUp =
            llmReview?.followUpQuestion ||
            (res.verdict === 'Accepted'
              ? `If input size on "${activeProblem.title}" scaled 100x larger, how would memory allocation or constant factors behave in your ${LANG_LABELS[activeLang]} code?`
              : `Looking at your first failing testcase, what input edge case caused your ${LANG_LABELS[activeLang]} output to diverge?`);

          setAttemptHistory((prev) => [
            {
              attempt: nextAttemptNo,
              verdict: recordedVerdict,
              acc: acceptancePct,
              timeStr: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            },
            ...prev,
          ]);

          setSubmittedInfo({
            score: finalScore,
            verdict: recordedVerdict,
            isFinalLocked: shouldLock,
            attemptNumber: nextAttemptNo,
            runtimeMs: res.runtimeMs,
            memoryMb: res.memoryMb,
            runtimeBeatsPct: opts.terminatedReason ? 0 : res.runtimeBeatsPct,
            memoryBeatsPct: opts.terminatedReason ? 0 : res.memoryBeatsPct,
            submissionAcceptanceRate: opts.terminatedReason
              ? Math.min(acceptancePct, 25)
              : acceptancePct,
            problemAcceptanceRate: res.problemAcceptanceRate,
            timeTakenSecs,
            submittedEarly,
            visiblePassed,
            visibleTotal,
            hiddenPassed: res.hiddenPassed,
            hiddenTotal: res.hiddenTotal,
            firstFailedCase: firstFailed
              ? { input: firstFailed.input, expected: firstFailed.expected, actual: firstFailed.actual }
              : undefined,
            terminatedReason: opts.terminatedReason,
            codeQualityFeedback: finalFeedback,
            aiSuggestions: finalSuggestions,
            followUpQuestion: finalFollowUp,
          });

          recordCodingSubmission({
            id: `csub-${Date.now()}-${nextAttemptNo}`,
            problemId: activeProblem.id,
            problemTitle: activeProblem.title,
            companyName: companyDisplay,
            topic: topicDisplay,
            difficulty: activeProblem.difficulty,
            language: activeLang,
            submittedCode: currentCode,
            score: finalScore,
            verdict: recordedVerdict,
            runtimeMs: res.runtimeMs,
            memoryMb: res.memoryMb,
            acceptanceRate: opts.terminatedReason ? Math.min(acceptancePct, 25) : acceptancePct,
            problemAcceptanceRate: res.problemAcceptanceRate,
            visiblePassed,
            visibleTotal,
            hiddenPassed: res.hiddenPassed,
            hiddenTotal: res.hiddenTotal,
            timeTakenSecs,
            submittedEarly,
            terminatedByProctoring: Boolean(opts.terminatedReason),
            terminationReason: opts.terminatedReason,
            submittedAt: new Date().toLocaleString(),
          });

          const codingSummary = {
            problemTitle: activeProblem.title,
            language: activeLang,
            submittedCode: currentCode,
            score: finalScore,
            visiblePassed,
            visibleTotal,
            hiddenPassed: res.hiddenPassed,
            hiddenTotal: res.hiddenTotal,
            timeComplexity: activeProblem.expectedComplexity.time,
            spaceComplexity: activeProblem.expectedComplexity.space,
            codeQualityFeedback: finalFeedback,
            aiSuggestions: finalSuggestions,
          };

          if (opts.terminatedReason) {
            pushToast('Coding Session Terminated', opts.terminatedReason, 'error');
          } else if (!shouldLock) {
            pushToast(
              `${recordedVerdict} (Attempt #${nextAttemptNo})`,
              `${visiblePassed}/${visibleTotal} visible, ${res.hiddenPassed}/${res.hiddenTotal} hidden passed. Edit your code and resubmit anytime!`,
              'warning'
            );
          } else if (isPracticeQuery || !interview) {
            pushToast(
              res.verdict === 'Accepted'
                ? 'Accepted (100% Testcases Passed)!'
                : submittedEarly
                ? 'Submitted & saved to Profile!'
                : 'Time expired — evaluated',
              `Acceptance: ${acceptancePct}% (${visiblePassed}/${visibleTotal} visible, ${res.hiddenPassed}/${res.hiddenTotal} hidden passed).`,
              finalScore >= 70 ? 'success' : 'warning'
            );
          } else {
            const rep = attachCodingToReport(interview.id, codingSummary);
            pushToast('Coding assessment completed!', 'Performance report updated.', 'success');
            navigate(`/candidate/reports/${rep?.id ?? `rep-${interview.id}`}`);
          }
        } catch (err) {
          submittedRef.current = false;
          setExecState('Completed');
          pushToast(
            'Evaluation Error',
            err instanceof Error ? err.message : 'Unable to evaluate submission. Please try again.',
            'error'
          );
        } finally {
          setIsSubmitting(false);
        }
      })();
    },
    [
      attachCodingToReport,
      companyDisplay,
      interview,
      isPracticeQuery,
      navigate,
      pushToast,
      recordCodingSubmission,
      stopCameraSafe,
      topicDisplay,
    ]
  );

  const handleRunCode = useCallback(() => {
    if (isFinalLocked || isSubmitting || isRunning) return;
    const reqSeq = ++runSeqRef.current;

    // Clear stale results from prior runs immediately
    setRunResult(null);
    setSelectedResultIdx(0);
    setIsRunning(true);
    setExecState('Running in Isolated Sandbox...');
    setDockTab('console');

    const activeCode = codeRef.current;
    const activeLang = langRef.current;
    const activeProb = problemRef.current;
    const activeCustom = customInputRef.current;

    void (async () => {
      try {
        const res = await executeCodeInSandbox(activeProb, activeLang, activeCode, activeCustom, false);
        if (reqSeq !== runSeqRef.current) return;
        setRunResult(res);
        setSelectedResultIdx(0);
        setExecState('Completed');
      } catch (err) {
        if (reqSeq !== runSeqRef.current) return;
        setExecState('Completed');
        pushToast(
          'Execution Error',
          err instanceof Error ? err.message : 'Failed to execute code in sandbox.',
          'error'
        );
      } finally {
        if (reqSeq === runSeqRef.current) {
          setIsRunning(false);
        }
      }
    })();
  }, [isFinalLocked, isRunning, isSubmitting, pushToast]);

  useEffect(() => {
    runShortcutRef.current = handleRunCode;
    submitShortcutRef.current = () => finalizeAndRecord({ autoExpired: false });
  }, [finalizeAndRecord, handleRunCode]);

  // Proctoring Strike & Notice Refs
  const handleProctorStrikeRef = useRef<(reason: string, detail: string) => void>(() => {});
  const handleProctorNoticeRef = useRef<(title: string, detail: string) => void>(() => {});

  useEffect(() => {
    handleProctorNoticeRef.current = (title: string, detail: string) => {
      if (submittedRef.current) return;
      const now = Date.now();
      if (now - lastNoticeAtRef.current < 20000) return;
      lastNoticeAtRef.current = now;
      setProctorBanner(`Notice (Not Counted): ${title} — ${detail}`);
      pushToast(`${title} (Not Counted)`, detail, 'info');
    };

    handleProctorStrikeRef.current = (reason: string, detail: string) => {
      if (submittedRef.current) return;
      const now = Date.now();
      if (now - lastStrikeAtRef.current < 25000) return;
      lastStrikeAtRef.current = now;
      missStreakRef.current = 0;

      const next = strikesRef.current + 1;
      strikesRef.current = next;

      if (next <= MAX_CHANCES) {
        setStrikesUsed(next);
        const rem = MAX_CHANCES - next;
        setProctorBanner(
          rem === 0
            ? `Final Warning (${next}/${MAX_CHANCES}): ${reason} — next violation ends coding session!`
            : `Proctoring Warning ${next}/${MAX_CHANCES}: ${reason} (${rem} chance(s) left).`
        );
        pushToast(`Warning ${next} of ${MAX_CHANCES}`, `${reason}: ${detail}`, 'warning');
      } else {
        setStrikesUsed(MAX_CHANCES);
        finalizeAndRecord({ terminatedReason: `${reason} — ${detail}` });
      }
    };
  }, [finalizeAndRecord, pushToast]);

  // Camera FaceDetector Proctoring + Debounced Tab/Window Blur monitoring
  useEffect(() => {
    if (!isCodingAllowed || !camReady || isFinalLocked) return;

    type FaceDetectorCtor = new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
      detect: (img: HTMLVideoElement) => Promise<{ boundingBox: DOMRectReadOnly }[]>;
    };
    const FaceDetectorApi = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector;
    const faceDetector = FaceDetectorApi
      ? new FaceDetectorApi({ fastMode: true, maxDetectedFaces: 3 })
      : null;

    const camInterval = window.setInterval(async () => {
      if (submittedRef.current || !videoRef.current || videoRef.current.readyState < 2) return;
      if (faceDetector) {
        try {
          const faces = await faceDetector.detect(videoRef.current);
          if (faces.length > 1) {
            missStreakRef.current += 1;
            setProctoringStatus('Alert: Multiple Faces');
            if (missStreakRef.current >= 4) {
              handleProctorStrikeRef.current(
                'Multiple Faces',
                `${faces.length} people detected in webcam frame.`
              );
            }
            return;
          }
          if (faces.length === 0) {
            missStreakRef.current += 1;
            setProctoringStatus('Notice: Face Not Visible');
            if (missStreakRef.current >= 14) {
              handleProctorStrikeRef.current(
                'No Face Detected',
                'Candidate left webcam view for over 10 seconds.'
              );
            } else if (missStreakRef.current >= 7) {
              handleProctorNoticeRef.current(
                'Face Out of Frame',
                'Please stay visible in front of your webcam.'
              );
            }
            return;
          }
          missStreakRef.current = 0;
          setProctoringStatus('Proctoring Active ✓');
        } catch {
          // Ignore unsupported runtime frame error
        }
      }
    }, 800);

    let visTimer: number | null = null;
    let blurTimer: number | null = null;

    const onVis = () => {
      if (document.hidden) {
        if (visTimer) window.clearTimeout(visTimer);
        visTimer = window.setTimeout(() => {
          if (document.hidden && !submittedRef.current) {
            handleProctorStrikeRef.current('Tab Switch', 'Switched browser tabs during coding.');
          }
        }, 2000);
      } else if (visTimer) {
        window.clearTimeout(visTimer);
        visTimer = null;
      }
    };

    const onBlur = () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (!document.hasFocus() && !submittedRef.current) {
          handleProctorStrikeRef.current(
            'Window Lost Focus',
            'Switched away from coding workbench for over 4 seconds.'
          );
        }
      }, 4000);
    };

    const onFocus = () => {
      if (blurTimer) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
    };

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(camInterval);
      if (visTimer) window.clearTimeout(visTimer);
      if (blurTimer) window.clearTimeout(blurTimer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [camReady, isCodingAllowed, isFinalLocked]);

  // 30-Minute Question Countdown (stops only when Accepted, time expires, or proctoring ends)
  useEffect(() => {
    if (!isCodingAllowed || !camReady || isFinalLocked) return;
    const t = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          window.clearInterval(t);
          finalizeAndRecord({ autoExpired: true });
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [camReady, finalizeAndRecord, isCodingAllowed, isFinalLocked]);

  if (!isCodingAllowed) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#080D1A] p-6 text-[#F8FAFC]">
        <GlassCard className="max-w-md p-8 text-center">
          <Badge variant="neutral">Interview Only</Badge>
          <h1 className="mt-3 text-xl font-bold">Coding Assessment Not Enabled</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">
            This mock interview was configured as <strong>Interview Only</strong>. You can still open
            the separate Coding Section anytime without completing an interview first.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Button onClick={() => navigate('/candidate/coding')}>
              Open Separate Coding Section
            </Button>
            <Button variant="secondary" onClick={() => navigate('/candidate/interviews')}>
              Return to My Interviews
            </Button>
          </div>
        </GlassCard>
      </div>
    );
  }

  // Mandatory Pre-Flight Camera Check before 30:00 coding timer begins
  if (!camReady && !isFinalLocked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#080D1A] p-6 text-[#F8FAFC]">
        <GlassCard glow className="w-full max-w-lg space-y-5 p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#22D3EE]/15 text-[#22D3EE]">
            <Camera className="h-8 w-8" />
          </div>
          <div>
            <Badge variant="cyan">Proctored Coding Workbench</Badge>
            <h1 className="mt-3 text-2xl font-bold text-white">Camera Check Required</h1>
            <p className="mt-1.5 text-sm text-[#94A3B8]">
              {companyDisplay} • {topicDisplay} ({problem.difficulty}) • 30 Min • 15 Test Cases (2 Visible)
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080D1A]/75 p-4 text-left text-xs text-[#94A3B8] space-y-1.5">
            <p className="font-semibold text-white">Assessment Rules:</p>
            <p>• Live webcam proctoring runs continuously with 3 integrity chances.</p>
            <p>• Editor starts clean with empty function signature only.</p>
            <p>• 30:00 timer begins once camera activates; submit early anytime once solved.</p>
          </div>
          {camError && (
            <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
              {camError}
            </div>
          )}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Button size="lg" disabled={camChecking} onClick={() => void enableCameraForCoding()}>
              <Camera className="h-4 w-4" />
              {camChecking ? 'Checking Camera...' : 'Enable Camera & Start Coding'}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => navigate(isPracticeQuery ? '/candidate/coding' : '/candidate/interviews')}
            >
              Back to Setup
            </Button>
          </div>
        </GlassCard>
      </div>
    );
  }

  const applyFreshQuestionState = (nextProb: CodingProblem) => {
    submittedRef.current = false;
    runSeqRef.current += 1;
    setIsRunning(false);
    setIsSubmitting(false);
    attemptCountRef.current = 0;
    strikesRef.current = 0;
    lastStrikeAtRef.current = 0;
    missStreakRef.current = 0;
    const freshStub = nextProb.starterCode[language];
    problemRef.current = nextProb;
    codeRef.current = freshStub;
    setProblem(nextProb);
    setCode(freshStub);
    setRunResult(null);
    setExecState('Idle');
    setAttemptHistory([]);
    setSubmittedInfo(null);
    setStrikesUsed(0);
    setProctorBanner(null);
    setSecondsLeft(QUESTION_SECONDS);
    setSelectedVisibleIdx(0);
    setSelectedResultIdx(0);
    setLeftTab('problem');
    setDockTab('cases');
  };

  const handleLoadNextProblem = () => {
    const nextProb = pickFreshProblem([problem.id], Date.now());
    applyFreshQuestionState(nextProb);
    void enableCameraForCoding();
  };

  const handleOpenSwitcher = () => {
    setDraftCompany(activeCompany);
    setDraftTopic(activeTopic);
    setDraftDifficulty(activeDifficulty || problem.difficulty || 'Medium');
    setSwitcherOpen(true);
  };

  const handleApplyCompanyTopic = () => {
    const cleanCompany = draftCompany.trim() || 'General Tech';
    const cleanTopic = draftTopic.trim() || 'Arrays & Hashing';
    const nextProb = resolveProblemForConfig({
      company: cleanCompany,
      topic: cleanTopic,
      difficulty: draftDifficulty,
      extraSeenIds: [problem.id],
      seed: Date.now(),
    });
    setActiveCompany(cleanCompany);
    setActiveTopic(cleanTopic);
    setActiveDifficulty(draftDifficulty);
    applyFreshQuestionState(nextProb);
    setSwitcherOpen(false);
    if (isPracticeQuery) {
      setSearchParams(
        {
          practice: '1',
          company: cleanCompany,
          topic: cleanTopic,
          level: draftDifficulty,
          lang: language,
          seed: String(Date.now()),
        },
        { replace: true }
      );
    }
    void enableCameraForCoding();
    pushToast(
      `Loaded ${cleanCompany} • ${cleanTopic}`,
      `${nextProb.title} (${nextProb.difficulty}) ready — 30:00 timer started.`,
      'success'
    );
  };

  const handleLeaveToCodingSetup = () => {
    stopCameraSafe();
    setSwitcherOpen(false);
    const params = new URLSearchParams({
      company: activeCompany,
      topic: activeTopic,
      level: activeDifficulty || problem.difficulty,
      lang: language,
    });
    navigate(`/candidate/coding?${params.toString()}`);
  };

  const handleLanguageChange = (nextLang: CodingLanguage) => {
    draftsRef.current[`${problem.id}:${language}`] = codeRef.current;
    const savedDraft = draftsRef.current[`${problem.id}:${nextLang}`];
    const nextCode = savedDraft ?? problem.starterCode[nextLang];
    langRef.current = nextLang;
    codeRef.current = nextCode;
    runSeqRef.current += 1;
    setLanguage(nextLang);
    setCode(nextCode);
    setRunResult(null);
    setIsRunning(false);
    setExecState('Idle');
  };

  const handleResetStub = () => {
    const stub = problem.starterCode[language];
    draftsRef.current[`${problem.id}:${language}`] = stub;
    codeRef.current = stub;
    runSeqRef.current += 1;
    setCode(stub);
    setRunResult(null);
    setIsRunning(false);
    setExecState('Idle');
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const visibleCases = problem.testCases.filter((t) => !t.isHidden);
  const hiddenCases = problem.testCases.filter((t) => t.isHidden);
  const totalCaseCount = problem.testCases.length;
  const activeVisibleCase = visibleCases[selectedVisibleIdx] ?? visibleCases[0];
  const chancesLeft = Math.max(0, MAX_CHANCES - strikesUsed);

  return (
    <div className="flex min-h-dvh flex-col bg-[#080D1A] text-[#F8FAFC]">
      {/* Unified Proctored IDE Header */}
      <header className="border-b border-white/10 bg-[#10182B]/95 px-4 py-2.5 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                stopCameraSafe();
                navigate(isPracticeQuery ? '/candidate/coding' : '/candidate/interviews');
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Setup
            </Button>
            <div className="h-5 w-px bg-white/10" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Code2 className="h-4 w-4 text-[#22D3EE]" />
                <span className="text-sm font-bold text-white sm:text-base">{problem.title}</span>
                <Badge
                  variant={
                    problem.difficulty === 'Easy'
                      ? 'success'
                      : problem.difficulty === 'Medium'
                      ? 'warning'
                      : 'error'
                  }
                >
                  {problem.difficulty}
                </Badge>
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                {companyDisplay} • {topicDisplay} • {totalCaseCount} Test Cases ({visibleCases.length}{' '}
                Visible / {hiddenCases.length} Hidden)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isFinalLocked && (
              <Badge variant={chancesLeft === 3 ? 'success' : chancesLeft === 1 ? 'error' : 'warning'}>
                <ShieldAlert className="h-3 w-3" />
                Chances Left: {chancesLeft}/{MAX_CHANCES}
              </Badge>
            )}

            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold sm:text-sm ${
                secondsLeft <= 60
                  ? 'border-[#EF4444]/50 bg-[#EF4444]/15 text-[#FCA5A5]'
                  : secondsLeft <= 300
                  ? 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FDE68A]'
                  : 'border-[#22D3EE]/30 bg-[#080D1A] text-[#22D3EE]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {isFinalLocked ? `Stopped • ${formatTimer(secondsLeft)}` : `${formatTimer(secondsLeft)} / 30:00`}
            </div>

            <Button
              size="sm"
              variant="secondary"
              disabled={isFinalLocked || isSubmitting || isRunning}
              onClick={handleRunCode}
            >
              <Play className="h-3.5 w-3.5 text-[#22D3EE]" />
              {isRunning ? 'Running...' : 'Run (2 Visible)'}
            </Button>

            <Button
              size="sm"
              disabled={isFinalLocked || isSubmitting}
              onClick={() => finalizeAndRecord({ autoExpired: false })}
            >
              <Send className="h-3.5 w-3.5" />
              {isSubmitting
                ? 'Evaluating (15 Tests)...'
                : isFinalLocked
                ? 'Accepted ✓'
                : submittedInfo
                ? 'Resubmit (15 Tests)'
                : 'Submit Early (15 Tests)'}
            </Button>

            <Button
              size="sm"
              variant="ghost"
              disabled={isSubmitting}
              onClick={handleOpenSwitcher}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#C4B5FD]" />
              Switch Company / Topic
            </Button>
          </div>
        </div>
      </header>

      {proctorBanner && !isFinalLocked && (
        <div
          className={`border-b px-4 py-2 text-xs ${
            proctorBanner.startsWith('Notice (Not Counted)')
              ? 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#A5F3FC]'
              : 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FCD34D]'
          }`}
        >
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {proctorBanner}
            </span>
            <button
              type="button"
              onClick={() => setProctorBanner(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Split Coding Workbench (Copy/Cut/Paste disabled across problem & editor) */}
      <main
        className="mx-auto grid w-full max-w-[1440px] flex-1 gap-3.5 p-3.5 lg:grid-cols-12"
        onCopyCapture={(e) => {
          e.preventDefault();
          pushToast('Copy Disabled', 'Copy/Paste is disabled during proctored coding.', 'warning');
        }}
        onCutCapture={(e) => {
          e.preventDefault();
          pushToast('Cut Disabled', 'Copy/Paste is disabled during proctored coding.', 'warning');
        }}
        onPasteCapture={(e) => {
          e.preventDefault();
          handleProctorStrikeRef.current(
            'Paste Blocked',
            'Attempted to paste into coding assessment.'
          );
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Left Pane: Problem Description, Submission Scorecard & Live Webcam Feed */}
        <GlassCard className="flex select-none flex-col overflow-hidden lg:col-span-5 lg:max-h-[calc(100dvh-78px)]">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#10182B]/70 px-4 py-2.5">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setLeftTab('problem')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  leftTab === 'problem'
                    ? 'bg-[#8B5CF6]/25 text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5 text-[#22D3EE]" />
                Description
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('submission')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  leftTab === 'submission'
                    ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                Result {submittedInfo ? `(${submittedInfo.score}%)` : ''}
              </button>
            </div>
            <Badge variant="neutral" className="font-mono text-[10px]">
              {problem.expectedComplexity.time} • {problem.expectedComplexity.space}
            </Badge>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {leftTab === 'submission' ? (
              submittedInfo ? (
                (() => {
                  const totalCasesPassed = submittedInfo.visiblePassed + submittedInfo.hiddenPassed;
                  const totalCasesAll = submittedInfo.visibleTotal + submittedInfo.hiddenTotal;
                  const isAccepted =
                    !submittedInfo.terminatedReason && submittedInfo.verdict === 'Accepted';
                  const priorAccepted = codingSubmissions.filter(
                    (s) => s.verdict === 'Accepted' || s.score === 100
                  ).length;
                  const personalAccRate =
                    codingSubmissions.length > 0
                      ? Number(((priorAccepted / codingSubmissions.length) * 100).toFixed(1))
                      : submittedInfo.submissionAcceptanceRate;

                  return (
                    <div className="space-y-4">
                      {/* LeetCode-style Verdict & Acceptance Card */}
                      <div
                        className={`rounded-2xl border p-5 ${
                          isAccepted
                            ? 'border-[#22C55E]/40 bg-gradient-to-br from-[#22C55E]/15 via-[#10182B] to-[#080D1A]'
                            : 'border-[#EF4444]/40 bg-gradient-to-br from-[#EF4444]/15 via-[#10182B] to-[#080D1A]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              {isAccepted ? (
                                <CheckCircle2 className="h-6 w-6 text-[#22C55E]" />
                              ) : (
                                <XCircle className="h-6 w-6 text-[#EF4444]" />
                              )}
                              <h3
                                className={`font-[family-name:var(--font-display)] text-xl font-extrabold ${
                                  isAccepted ? 'text-[#22C55E]' : 'text-[#FCA5A5]'
                                }`}
                              >
                                {submittedInfo.terminatedReason
                                  ? 'Session Terminated'
                                  : submittedInfo.verdict}
                              </h3>
                            </div>
                            <p className="mt-1 text-xs text-[#94A3B8]">
                              {totalCasesPassed} / {totalCasesAll} testcases passed •{' '}
                              {submittedInfo.submittedEarly
                                ? `Submitted in ${formatTimer(submittedInfo.timeTakenSecs)}`
                                : 'Auto-submitted at time limit'}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                              Testcase Acceptance
                            </p>
                            <p
                              className={`font-mono text-2xl font-extrabold ${
                                isAccepted ? 'text-[#22C55E]' : 'text-[#F8FAFC]'
                              }`}
                            >
                              {submittedInfo.submissionAcceptanceRate}%
                            </p>
                          </div>
                        </div>

                        {/* Segmented Progress Bar */}
                        <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full transition-all duration-500 ${
                              isAccepted
                                ? 'bg-gradient-to-r from-[#22C55E] to-[#22D3EE]'
                                : 'bg-gradient-to-r from-[#EF4444] to-[#F59E0B]'
                            }`}
                            style={{
                              width: `${Math.max(4, submittedInfo.submissionAcceptanceRate)}%`,
                            }}
                          />
                        </div>

                        {submittedInfo.terminatedReason && (
                          <p className="mt-2.5 text-xs text-[#FCA5A5]">
                            Reason: {submittedInfo.terminatedReason}
                          </p>
                        )}

                        {/* LeetCode Acceptance Rate + Runtime + Memory Metrics */}
                        <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                          <div className="rounded-xl border border-white/10 bg-[#080D1A]/85 p-3">
                            <div className="flex items-center justify-between text-[#94A3B8]">
                              <span>Runtime</span>
                              {isAccepted && (
                                <span className="font-semibold text-[#22C55E]">
                                  Beats {submittedInfo.runtimeBeatsPct}%
                                </span>
                              )}
                            </div>
                            <p className="mt-1 font-mono text-base font-bold text-white">
                              {submittedInfo.runtimeMs} <span className="text-xs font-normal text-[#94A3B8]">ms</span>
                            </p>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-[#080D1A]/85 p-3">
                            <div className="flex items-center justify-between text-[#94A3B8]">
                              <span>Memory</span>
                              {isAccepted && (
                                <span className="font-semibold text-[#22D3EE]">
                                  Beats {submittedInfo.memoryBeatsPct}%
                                </span>
                              )}
                            </div>
                            <p className="mt-1 font-mono text-base font-bold text-white">
                              {submittedInfo.memoryMb} <span className="text-xs font-normal text-[#94A3B8]">MB</span>
                            </p>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-[#080D1A]/85 p-3">
                            <p className="text-[#94A3B8]">Problem Acceptance Rate</p>
                            <p className="mt-1 font-mono text-base font-bold text-[#C4B5FD]">
                              {submittedInfo.problemAcceptanceRate}%
                            </p>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-[#080D1A]/85 p-3">
                            <p className="text-[#94A3B8]">Your Acceptance Rate</p>
                            <p className="mt-1 font-mono text-base font-bold text-[#22D3EE]">
                              {personalAccRate}%
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px]">
                          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#080D1A]/60 px-3 py-2">
                            <span className="text-[#94A3B8]">Visible Cases</span>
                            <span className="font-mono font-bold text-[#F8FAFC]">
                              {submittedInfo.visiblePassed}/{submittedInfo.visibleTotal}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#080D1A]/60 px-3 py-2">
                            <span className="text-[#94A3B8]">Hidden Cases</span>
                            <span className="font-mono font-bold text-[#F8FAFC]">
                              {submittedInfo.hiddenPassed}/{submittedInfo.hiddenTotal}
                            </span>
                          </div>
                        </div>
                      </div>

                      {submittedInfo.firstFailedCase && (
                        <div className="space-y-2 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 p-4 font-mono text-xs">
                          <p className="font-sans text-xs font-bold text-[#FCA5A5]">
                            Failed Testcase Mismatch
                          </p>
                          <div className="rounded-lg bg-[#080D1A]/85 p-2.5">
                            <span className="text-[#94A3B8]">Input: </span>
                            <span className="break-all text-[#F8FAFC]">
                              {submittedInfo.firstFailedCase.input}
                            </span>
                          </div>
                          <div className="rounded-lg bg-[#080D1A]/85 p-2.5">
                            <span className="text-[#94A3B8]">Your Output: </span>
                            <span className="break-all text-[#FCA5A5]">
                              {submittedInfo.firstFailedCase.actual}
                            </span>
                          </div>
                          <div className="rounded-lg bg-[#080D1A]/85 p-2.5">
                            <span className="text-[#94A3B8]">Expected Output: </span>
                            <span className="break-all text-[#22C55E]">
                              {submittedInfo.firstFailedCase.expected}
                            </span>
                          </div>
                        </div>
                      )}

                      {!isFinalLocked && (
                        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 p-3.5 text-xs text-[#FDE68A]">
                          <p className="font-semibold text-white">
                            Attempt #{submittedInfo.attemptNumber} did not pass all 15 tests.
                          </p>
                          <p className="mt-1">
                            Your editor and camera remain active — fix your logic in the editor and click{' '}
                            <strong>Resubmit (15 Tests)</strong> anytime while the timer runs.
                          </p>
                        </div>
                      )}

                      {submittedInfo.codeQualityFeedback && (
                        <div className="space-y-2.5 rounded-xl border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 p-4 text-xs">
                          <p className="font-semibold uppercase tracking-wider text-[#C4B5FD]">
                            Aria Code Review &amp; Complexity Feedback
                          </p>
                          <p className="leading-relaxed text-[#E2E8F0]">
                            {submittedInfo.codeQualityFeedback}
                          </p>
                          {submittedInfo.aiSuggestions && submittedInfo.aiSuggestions.length > 0 && (
                            <ul className="list-disc space-y-1 pl-4 text-[#CBD5E1]">
                              {submittedInfo.aiSuggestions.map((tip, i) => (
                                <li key={i}>{tip}</li>
                              ))}
                            </ul>
                          )}
                          {submittedInfo.followUpQuestion && (
                            <div className="rounded-lg border border-white/10 bg-[#080D1A]/75 p-2.5 text-[#93C5FD]">
                              <span className="font-semibold text-white">Follow-up Reflection: </span>
                              {submittedInfo.followUpQuestion}
                            </div>
                          )}
                        </div>
                      )}

                      {attemptHistory.length > 0 && (
                        <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3 text-[11px]">
                          <p className="font-semibold uppercase tracking-wider text-[#94A3B8]">
                            Submission Attempts ({attemptHistory.length})
                          </p>
                          <div className="space-y-1">
                            {attemptHistory.slice(0, 4).map((att) => (
                              <div key={att.attempt} className="flex items-center justify-between">
                                <span className="text-[#CBD5E1]">
                                  Attempt #{att.attempt} • {att.timeStr}
                                </span>
                                <span
                                  className={`font-mono font-semibold ${
                                    att.verdict === 'Accepted' ? 'text-[#22C55E]' : 'text-[#FCA5A5]'
                                  }`}
                                >
                                  {att.verdict} ({att.acc}%)
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2.5">
                        {!isFinalLocked && (
                          <Button
                            size="sm"
                            disabled={isSubmitting}
                            onClick={() => finalizeAndRecord({ autoExpired: false })}
                          >
                            <Send className="h-3.5 w-3.5" />
                            {isSubmitting ? 'Evaluating...' : 'Resubmit Edited Code'}
                          </Button>
                        )}
                        {!isFinalLocked && !isPracticeQuery && interview && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isSubmitting}
                            onClick={() => finalizeAndRecord({ forceFinish: true })}
                          >
                            Finish &amp; Attach Current Score
                          </Button>
                        )}
                        {isFinalLocked && (
                          <Button size="sm" onClick={handleLoadNextProblem}>
                            Next Unseen Question ({topicDisplay})
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={handleOpenSwitcher}
                        >
                          Change Company / Topic
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            stopCameraSafe();
                            navigate('/candidate/profile');
                          }}
                        >
                          View Profile History
                        </Button>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#080D1A]/60 p-6 text-center text-xs text-[#94A3B8]">
                  Implement your solution in the code editor and click{' '}
                  <strong className="text-white">Submit Early (15 Tests)</strong> anytime once solved.
                </div>
              )
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="cyan">{companyDisplay}</Badge>
                  <Badge variant="purple">{topicDisplay}</Badge>
                  <Badge variant="neutral">30 Min Limit</Badge>
                </div>

                <div>
                  <h2 className="text-base font-bold text-[#F8FAFC]">{problem.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">{problem.description}</p>
                </div>

                {/* Visible Examples */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
                    Examples (2 Visible Cases)
                  </h3>
                  {visibleCases.map((vc, idx) => (
                    <div
                      key={vc.id}
                      className="rounded-xl border border-white/10 bg-[#080D1A]/80 p-3.5 font-mono text-xs"
                    >
                      <p className="mb-1.5 font-sans text-[11px] font-semibold text-[#C4B5FD]">
                        Example {idx + 1}
                      </p>
                      <p className="text-[#94A3B8]">
                        <span className="text-[#F8FAFC]">Input: </span>
                        {vc.input}
                      </p>
                      <p className="mt-1 text-[#22C55E]">
                        <span className="text-[#F8FAFC]">Output: </span>
                        {vc.expectedOutput}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Constraints */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#93C5FD]">
                    Constraints
                  </h3>
                  <ul className="mt-2 space-y-1.5 font-mono text-xs text-[#E2E8F0]">
                    {problem.constraints.map((c) => (
                      <li key={c} className="rounded-lg border border-white/5 bg-[#080D1A]/75 px-3 py-1.5">
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#8B5CF6]/25 bg-[#8B5CF6]/10 p-3.5 text-xs text-[#C4B5FD]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-semibold text-white">
                      <ShieldCheck className="h-4 w-4 text-[#22D3EE]" />
                      15 Test Cases (2 Visible • 13 Hidden)
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowComplexityHint((v) => !v)}
                      className="text-[11px] font-semibold text-[#22D3EE] hover:underline cursor-pointer"
                    >
                      {showComplexityHint ? 'Hide Target' : 'Complexity Target'}
                    </button>
                  </div>
                  {showComplexityHint && (
                    <p className="mt-2 font-mono text-[11px] text-[#E2E8F0]">
                      Expected: Time {problem.expectedComplexity.time} • Space {problem.expectedComplexity.space}
                    </p>
                  )}
                  <p className="mt-1 text-[#94A3B8]">
                    Shortcuts: <kbd className="rounded bg-white/10 px-1 text-white">Ctrl+Enter</kbd> Run •{' '}
                    <kbd className="rounded bg-white/10 px-1 text-white">Ctrl+Shift+Enter</kbd> Submit.
                  </p>
                </div>
              </>
            )}

            {/* Compact Live Webcam Proctoring Widget */}
            {!isFinalLocked && (
              <div className="overflow-hidden rounded-xl border border-white/15 bg-[#080D1A]/85">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#F8FAFC]">
                    <Eye className="h-3.5 w-3.5 text-[#22D3EE]" />
                    Live Proctoring Feed
                  </span>
                  <Badge
                    variant={
                      proctoringStatus.includes('Alert')
                        ? 'error'
                        : proctoringStatus.includes('Notice')
                        ? 'warning'
                        : 'success'
                    }
                  >
                    {proctoringStatus}
                  </Badge>
                </div>
                <div className="relative h-32 w-full bg-black">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full scale-x-[-1] object-cover"
                  />
                </div>
              </div>
            )}
          </div>
        </GlassCard>

        {/* Right Pane: Code Editor + Bottom Testcase/Console Dock */}
        <div className="flex flex-col gap-3.5 lg:col-span-7 lg:max-h-[calc(100dvh-78px)]">
          <GlassCard className="flex flex-1 flex-col overflow-hidden">
            {/* Editor Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#10182B] px-4 py-2 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="rounded-md border border-white/10 bg-[#080D1A] px-2.5 py-1 font-mono text-[11px] text-[#22D3EE]">
                  solution.{LANG_EXT[language]}
                </span>
                <select
                  aria-label="Select programming language"
                  disabled={isFinalLocked}
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as CodingLanguage)}
                  className="rounded-lg border border-white/15 bg-[#080D1A] px-2.5 py-1 text-xs font-semibold text-[#F8FAFC] outline-none focus:border-[#8B5CF6] disabled:opacity-60"
                >
                  {allowedLanguages.map((lang) => (
                    <option key={lang} value={lang}>
                      {LANG_LABELS[lang]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setEditorFontSize((s) => (s === 13 ? 14 : s === 14 ? 15 : 13))}
                  title="Cycle editor font size"
                  className="rounded-md border border-white/10 bg-[#080D1A] px-2 py-1 font-mono text-[10px] text-[#94A3B8] hover:text-white cursor-pointer"
                >
                  {editorFontSize}px
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden rounded border border-white/10 bg-[#080D1A] px-2 py-0.5 text-[10px] text-[#22C55E] sm:inline">
                  Auto-Saved
                </span>
                <span className="hidden rounded border border-white/10 bg-[#080D1A] px-2 py-0.5 text-[10px] text-[#F59E0B] sm:inline">
                  Copy / Paste Disabled
                </span>
                <span className="hidden text-[11px] text-[#94A3B8] sm:inline">{execState}</span>
                <button
                  type="button"
                  disabled={isFinalLocked}
                  onClick={handleResetStub}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#94A3B8] hover:border-white/25 hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Code
                </button>
              </div>
            </div>

            {/* Clean Monaco Editor (Ctrl+Enter Run, Ctrl+Shift+Enter Submit, Copy/Paste intercepted) */}
            <div className="min-h-[300px] flex-1">
              <Editor
                height="100%"
                language={language === 'cpp' ? 'cpp' : language === 'c' ? 'c' : language}
                theme="vs-dark"
                value={code}
                onChange={(val) => {
                  const next = val ?? '';
                  codeRef.current = next;
                  draftsRef.current[`${problem.id}:${language}`] = next;
                  setCode(next);
                }}
                onMount={(editor, monaco) => {
                  const blockAction = () => {
                    pushToast(
                      'Copy / Paste Disabled',
                      'Write your code directly in the editor.',
                      'warning'
                    );
                  };
                  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, blockAction);
                  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, blockAction);
                  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, blockAction);
                  editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Insert, blockAction);
                  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () =>
                    runShortcutRef.current()
                  );
                  editor.addCommand(
                    monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
                    () => submitShortcutRef.current()
                  );
                }}
                options={{
                  readOnly: isFinalLocked,
                  contextmenu: false,
                  dropIntoEditor: { enabled: false },
                  minimap: { enabled: false },
                  fontSize: editorFontSize,
                  fontFamily: 'JetBrains Mono, monospace',
                  scrollBeyondLastLine: false,
                  padding: { top: 14, bottom: 14 },
                  automaticLayout: true,
                }}
              />
            </div>
          </GlassCard>

          {/* LeetCode-Style Bottom Testcase & Test Result Dock */}
          <GlassCard className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDockTab('cases')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    dockTab === 'cases'
                      ? 'bg-[#8B5CF6]/25 text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Testcase ({visibleCases.length} Visible • {hiddenCases.length} Hidden)
                </button>
                <button
                  type="button"
                  onClick={() => setDockTab('console')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    dockTab === 'console'
                      ? 'bg-[#3B82F6]/25 text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  Test Result
                  {runResult && (
                    <span
                      className={`h-2 w-2 rounded-full ${
                        runResult.verdict === 'Accepted' ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                      }`}
                    />
                  )}
                </button>
              </div>
              <span className="text-[11px] text-[#94A3B8]">
                Suite: <strong className="text-white">{totalCaseCount} Cases</strong>
              </span>
            </div>

            {dockTab === 'cases' ? (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {visibleCases.map((vc, idx) => (
                    <button
                      key={vc.id}
                      type="button"
                      onClick={() => {
                        setUseCustomCaseTab(false);
                        setSelectedVisibleIdx(idx);
                      }}
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer ${
                        !useCustomCaseTab && selectedVisibleIdx === idx
                          ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                          : 'border-white/10 bg-[#080D1A]/70 text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      Case {idx + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setUseCustomCaseTab(true)}
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer ${
                      useCustomCaseTab
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#C4B5FD]'
                        : 'border-white/10 bg-[#080D1A]/70 text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    + Custom Testcase
                  </button>
                  <span className="ml-auto inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080D1A]/70 px-2.5 py-1 text-[11px] text-[#94A3B8]">
                    <Lock className="h-3 w-3 text-[#8B5CF6]" />
                    + {hiddenCases.length} Hidden
                  </span>
                </div>

                {useCustomCaseTab ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                      <span>Enter arguments (e.g. `data=[1,2,3], k=2` or `[1,2,3], 2`)</span>
                      {activeVisibleCase && (
                        <button
                          type="button"
                          onClick={() => setCustomInput(activeVisibleCase.input)}
                          className="text-[#22D3EE] hover:underline cursor-pointer"
                        >
                          Use Case {selectedVisibleIdx + 1}
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={2}
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder={activeVisibleCase?.input || 'data=[1, 2, 3], k=2'}
                      className="w-full rounded-xl border border-white/15 bg-[#080D1A]/85 px-3 py-2 font-mono text-xs text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                ) : (
                  activeVisibleCase && (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-white/10 bg-[#080D1A]/80 p-3 font-mono text-xs">
                        <p className="mb-1 font-sans text-[10px] font-semibold uppercase text-[#94A3B8]">
                          Input
                        </p>
                        <p className="break-all text-[#F8FAFC]">{activeVisibleCase.input}</p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[#080D1A]/80 p-3 font-mono text-xs">
                        <p className="mb-1 font-sans text-[10px] font-semibold uppercase text-[#94A3B8]">
                          Expected Output
                        </p>
                        <p className="break-all text-[#22C55E]">{activeVisibleCase.expectedOutput}</p>
                      </div>
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {runResult ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-[family-name:var(--font-display)] text-base font-extrabold ${
                            runResult.verdict === 'Accepted' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                          }`}
                        >
                          {runResult.verdict}
                        </span>
                        <span className="rounded-md border border-white/10 bg-[#080D1A] px-2 py-0.5 font-mono text-[11px] text-[#22D3EE]">
                          Runtime: {runResult.runtimeMs} ms
                        </span>
                      </div>
                      <span className="font-mono text-[#94A3B8]">
                        {runResult.visibleResults.filter((v) => v.passed).length}/
                        {runResult.visibleResults.length} Visible • {runResult.submissionAcceptanceRate}% Pass Rate
                      </span>
                    </div>

                    {runResult.status === 'Error' &&
                      (runResult.verdict === 'Compile Error' || runResult.verdict === 'Runtime Error') && (
                        <pre className="overflow-x-auto rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 font-mono text-xs text-[#FCA5A5]">
                          {runResult.stdout}
                        </pre>
                      )}

                    {/* LeetCode Case Selector Pills + Detailed View */}
                    <div className="flex flex-wrap items-center gap-2">
                      {runResult.visibleResults.map((vr, i) => (
                        <button
                          key={vr.id}
                          type="button"
                          onClick={() => setSelectedResultIdx(i)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer ${
                            selectedResultIdx === i
                              ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-white'
                              : 'border-white/10 bg-[#080D1A]/70 text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              vr.passed ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                            }`}
                          />
                          Case {i + 1}
                        </button>
                      ))}
                    </div>

                    {(() => {
                      const activeRes =
                        runResult.visibleResults[selectedResultIdx] ?? runResult.visibleResults[0];
                      if (!activeRes) return null;
                      return (
                        <div className="space-y-2 font-mono text-xs">
                          <div className="rounded-xl border border-white/10 bg-[#080D1A]/80 px-3 py-2">
                            <span className="text-[#94A3B8]">Input: </span>
                            <span className="break-all text-[#F8FAFC]">{activeRes.input}</span>
                          </div>
                          {activeRes.stdout && (
                            <div className="rounded-xl border border-white/10 bg-[#080D1A]/80 px-3 py-2">
                              <p className="mb-1 text-[10px] uppercase text-[#94A3B8]">Stdout</p>
                              <pre className="whitespace-pre-wrap text-[#E2E8F0]">{activeRes.stdout}</pre>
                            </div>
                          )}
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div className="rounded-xl border border-white/10 bg-[#080D1A]/80 px-3 py-2">
                              <p className="mb-0.5 text-[10px] uppercase text-[#94A3B8]">Output</p>
                              <p
                                className={`break-all ${
                                  activeRes.passed ? 'text-[#22C55E]' : 'text-[#FCA5A5]'
                                }`}
                              >
                                {activeRes.actual}
                              </p>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-[#080D1A]/80 px-3 py-2">
                              <p className="mb-0.5 text-[10px] uppercase text-[#94A3B8]">Expected</p>
                              <p className="break-all text-[#22C55E]">{activeRes.expected}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {customInput.trim() && runResult.stdout.includes('[Custom Input]') && (
                      <pre className="overflow-x-auto rounded-xl border border-[#22D3EE]/30 bg-[#080D1A] p-3 font-mono text-xs text-[#A5F3FC]">
                        {runResult.stdout.slice(runResult.stdout.indexOf('[Custom Input]'))}
                      </pre>
                    )}

                    {submittedInfo && (
                      <div className="flex items-center justify-between rounded-lg border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#C4B5FD]">
                          <Lock className="h-3.5 w-3.5" />
                          Hidden Suite (#3–#{totalCaseCount})
                        </span>
                        <span className="font-semibold text-[#F8FAFC]">
                          {submittedInfo.hiddenPassed}/{submittedInfo.hiddenTotal} Passed
                        </span>
                      </div>
                    )}
                  </>
                ) : isRunning || isSubmitting ? (
                  <div className="flex items-center justify-center gap-2.5 py-6 text-xs text-[#22D3EE]">
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#22D3EE] border-t-transparent" />
                    <span>Executing in real {LANG_LABELS[language]} runtime...</span>
                  </div>
                ) : (
                  <p className="py-5 text-center text-xs text-[#94A3B8]">
                    Write your solution and press <strong>Run</strong> (<kbd className="rounded bg-white/10 px-1">Ctrl+Enter</kbd>) or{' '}
                    <strong>Submit</strong> (<kbd className="rounded bg-white/10 px-1">Ctrl+Shift+Enter</kbd>).
                  </p>
                )}
              </div>
            )}
          </GlassCard>
        </div>
      </main>

      <ModalDialog
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        title="Change Company, Topic or Difficulty"
        subtitle="Load a fresh coding challenge immediately or return to the full Assessment Studio."
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#22D3EE]">Target Company</label>
            <input
              type="text"
              value={draftCompany}
              onChange={(e) => setDraftCompany(e.target.value)}
              placeholder="e.g., Google, Amazon, Zoho, Flipkart, Stripe..."
              className="w-full rounded-xl border border-white/15 bg-[#080D1A]/85 px-3.5 py-2 text-sm text-[#F8FAFC] outline-none focus:border-[#22D3EE]"
            />
            <div className="flex flex-wrap gap-1.5">
              {SWITCHER_COMPANIES.map((comp) => (
                <button
                  key={comp}
                  type="button"
                  onClick={() => setDraftCompany(comp)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    draftCompany.trim().toLowerCase() === comp.toLowerCase()
                      ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                      : 'border-white/10 bg-[#080D1A]/70 text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {comp}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#C4B5FD]">Coding Topic</label>
            <input
              type="text"
              value={draftTopic}
              onChange={(e) => setDraftTopic(e.target.value)}
              placeholder="Pick or type a DSA topic..."
              className="w-full rounded-xl border border-white/15 bg-[#080D1A]/85 px-3.5 py-2 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
            />
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {CODING_TOPIC_PRESETS.map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setDraftTopic(tp)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    draftTopic.trim().toLowerCase() === tp.toLowerCase()
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-white'
                      : 'border-white/10 bg-[#080D1A]/70 text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {tp}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#22C55E]">Difficulty</label>
            <div className="grid grid-cols-3 gap-2">
              {SWITCHER_DIFFICULTIES.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDraftDifficulty(lvl)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    draftDifficulty === lvl
                      ? 'border-[#22C55E] bg-[#22C55E]/15 text-white'
                      : 'border-white/10 bg-[#080D1A]/70 text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <Button type="button" size="sm" variant="ghost" onClick={handleLeaveToCodingSetup}>
              Open Full Studio Setup
            </Button>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setSwitcherOpen(false)}>
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleApplyCompanyTopic}>
                Apply &amp; Load Question
              </Button>
            </div>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
