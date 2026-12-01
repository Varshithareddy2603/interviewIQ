import {
  AlertOctagon,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Eye,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  PhoneOff,
  RotateCcw,
  Send,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { useApp } from '../../context/AppContext';
import type { AttentionAlert, QuestionEvaluation } from '../../types';
import {
  addGlobalUsedQuestions,
  buildInterviewQuestions,
  deriveQuestionTopic,
  evaluateSingleAnswer,
  generateAdaptiveNextQuestion,
  getGlobalUsedQuestions,
  shouldConcludeInterview,
  type GeneratedQuestionPlan,
} from '../../utils/aiSimulator';
import {
  fetchLlmAdaptiveNextQuestion,
  fetchLlmInterviewQuestions,
  getLlmStatus,
  type LlmStatus,
} from '../../utils/llmQuestionClient';
import { mediaSession } from '../../utils/mediaSession';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface CaptionMessage {
  id: string;
  speaker: 'AI' | 'Candidate';
  text: string;
  timestamp: string;
}

interface BaselineProfile {
  centerLuma: number;
  lrBalance: number;
  lowerLuma: number;
  skinCenterRatio: number;
  skinCentroidY: number;
  outerSkinRatio: number;
}

const MAX_CHANCES = 3;
const GAP_AUTO_NEXT_MS = 5500;

export function LiveAIInterview() {
  const { id } = useParams();
  const {
    interviews,
    settings,
    usedInterviewQuestions,
    completeInterviewSession,
    recordUsedInterviewQuestions,
    pushToast,
  } = useApp();
  const navigate = useNavigate();

  const interview = interviews.find((i) => i.id === id);

  const [baseQuestions] = useState<GeneratedQuestionPlan[]>(() => {
    if (!interview) return [];
    const combinedPrior = [...usedInterviewQuestions, ...getGlobalUsedQuestions()];
    const preloaded = interview.preloadedQuestions || [];
    const seenKeys = new Set(
      combinedPrior.map((q) =>
        q.toLowerCase().replace(/\s+/g, ' ').trim()
      )
    );
    const unseenPreloaded = preloaded
      .filter((q) => !seenKeys.has(q.text.toLowerCase().replace(/\s+/g, ' ').trim()))
      .map((q) => ({ ...q, focusTopic: deriveQuestionTopic(q.text, q.focusTopic) }));
    const fallbackPool = buildInterviewQuestions(interview, combinedPrior);
    return unseenPreloaded.length > 0 ? [...unseenPreloaded, ...fallbackPool] : fallbackPool;
  });

  const firstQuestionText = baseQuestions[0]?.text ?? '';
  const initialFocusTopic = firstQuestionText
    ? deriveQuestionTopic(firstQuestionText, baseQuestions[0]?.focusTopic)
    : 'Technical';

  const extraFactor = interview?.accommodations?.extraTime25 ? 1.25 : 1;
  const answerWaitLimit = Math.round(35 * extraFactor);

  const [phase, setPhase] = useState<'active' | 'completed' | 'terminated'>('active');
  const phaseRef = useRef<'active' | 'completed' | 'terminated'>('active');

  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestionText, setCurrentQuestionText] = useState(firstQuestionText);
  const [currentQuestionType, setCurrentQuestionType] = useState<'Primary' | 'Follow-up'>('Primary');
  const [currentFocusTopic, setCurrentFocusTopic] = useState(initialFocusTopic);
  const [interviewerFocus, setInterviewerFocus] = useState(
    initialFocusTopic ? `Evaluating ${initialFocusTopic}` : 'Adaptive technical evaluation'
  );
  const askedTextsRef = useRef<string[]>(firstQuestionText ? [firstQuestionText] : []);
  const consecutiveFollowUpsRef = useRef(0);
  const isAdvancingRef = useRef(false);
  const [isAdvancingQuestion, setIsAdvancingQuestion] = useState(false);
  const llmStatusRef = useRef<LlmStatus>({ configured: false, provider: null, model: '' });
  const llmQueueRef = useRef<GeneratedQuestionPlan[]>([]);

  const [answerText, setAnswerText] = useState('');
  const [interimSpeech, setInterimSpeech] = useState('');
  const interimSpeechRef = useRef('');
  const [answerStarted, setAnswerStarted] = useState(false);
  const answerStartedRef = useRef(false);
  const [gapCountdown, setGapCountdown] = useState<number | null>(null);
  const lastAnswerActivityAtRef = useRef(0);

  const [evaluations, setEvaluations] = useState<QuestionEvaluation[]>([]);
  const [captions, setCaptions] = useState<CaptionMessage[]>(() =>
    interview && firstQuestionText
      ? [
          {
            id: 'cap-q1',
            speaker: 'AI',
            text: firstQuestionText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]
      : []
  );

  const [micEnabled, setMicEnabled] = useState(true);
  const micEnabledRef = useRef(true);
  const [camState, setCamState] = useState<'connecting' | 'live' | 'error'>(() =>
    mediaSession.isCamLive() ? 'live' : 'connecting'
  );
  const [screenLive, setScreenLive] = useState(() => mediaSession.isScreenLive());
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));

  const [ttsEnabled, setTtsEnabled] = useState(settings.voiceAutoPlay);
  const [voiceRate, setVoiceRate] = useState(settings.voiceRate || 1.0);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isListeningSpeech, setIsListeningSpeech] = useState(false);
  const speechRecRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const speechRestartTimerRef = useRef<number | null>(null);

  // Per-question wait countdown (closes the moment candidate starts answering)
  const [questionSecondsLeft, setQuestionSecondsLeft] = useState(answerWaitLimit);

  // 3-Chance Proctoring State
  const [calibrationSecs, setCalibrationSecs] = useState(3);
  const [proctoringArmed, setProctoringArmed] = useState(false);
  const [strikesUsed, setStrikesUsed] = useState(0);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [terminationReason, setTerminationReason] = useState<string>('');
  const [attentionStatus, setAttentionStatus] = useState<string>('Calibrating...');
  const [attentionAlerts, setAttentionAlerts] = useState<AttentionAlert[]>([]);

  const [secondsLeft, setSecondsLeft] = useState(
    Math.round((interview?.durationMinutes ?? 30) * 60 * extraFactor)
  );
  const secondsLeftRef = useRef(secondsLeft);

  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [generatedReportId, setGeneratedReportId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baselineRef = useRef<BaselineProfile | null>(null);
  const prevPixelsRef = useRef<Uint8ClampedArray | null>(null);
  const needsReanchorRef = useRef(false);
  const missStreakRef = useRef(0);
  const speechStreakRef = useRef(0);
  const strikesRef = useRef(0);
  const lastStrikeAtRef = useRef(0);
  const lastSoftWarningAtRef = useRef(0);
  const lastTypedAtRef = useRef(0);
  const lastSpokenTokenAtRef = useRef(0);
  const isAiSpeakingRef = useRef(false);

  // Stable refs so camera & proctoring effects NEVER restart when switching questions
  const answerTextRef = useRef(answerText);
  const evaluationsRef = useRef(evaluations);
  const currentQuestionTextRef = useRef(currentQuestionText);
  const currentQuestionTypeRef = useRef(currentQuestionType);
  const currentFocusTopicRef = useRef(currentFocusTopic);
  const attentionAlertsRef = useRef(attentionAlerts);

  useEffect(() => {
    answerTextRef.current = answerText;
  }, [answerText]);
  useEffect(() => {
    evaluationsRef.current = evaluations;
  }, [evaluations]);
  useEffect(() => {
    currentQuestionTextRef.current = currentQuestionText;
  }, [currentQuestionText]);
  useEffect(() => {
    currentQuestionTypeRef.current = currentQuestionType;
  }, [currentQuestionType]);
  useEffect(() => {
    currentFocusTopicRef.current = currentFocusTopic;
  }, [currentFocusTopic]);
  useEffect(() => {
    attentionAlertsRef.current = attentionAlerts;
  }, [attentionAlerts]);
  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);
  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  const stopSpeechRecognition = useCallback(() => {
    if (speechRestartTimerRef.current) {
      window.clearTimeout(speechRestartTimerRef.current);
      speechRestartTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.abort();
      } catch {
        // ignore abort errors
      }
      speechRecRef.current = null;
    }
    setIsListeningSpeech(false);
  }, []);

  const stopAllSpeech = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    isAiSpeakingRef.current = false;
    setIsAiSpeaking(false);
  }, []);

  const markAnswerActivity = useCallback(() => {
    if (phaseRef.current !== 'active') return;
    lastAnswerActivityAtRef.current = Date.now();
    if (!answerStartedRef.current) {
      answerStartedRef.current = true;
      setAnswerStarted(true);
    }
    setGapCountdown(null);
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
    if (phase !== 'active') {
      stopAllSpeech();
      stopSpeechRecognition();
    }
  }, [phase, stopAllSpeech, stopSpeechRecognition]);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    syncVoices();
    window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
    };
  }, []);

  const speakPrompt = useCallback(
    (text: string, forceSpeak = false) => {
      if (phaseRef.current !== 'active') return;
      if ((!ttsEnabled && !forceSpeak) || !('speechSynthesis' in window) || !text) return;
      try {
        stopSpeechRecognition();
        window.speechSynthesis.cancel();
        const spokenText = text.replace(/^\[[^\]]+\]\s*/, '');
        const utter = new SpeechSynthesisUtterance(spokenText);
        utter.rate = voiceRate;
        utter.pitch = 1.02;
        const available = voices.length > 0 ? voices : window.speechSynthesis.getVoices();
        const preferred =
          available.find(
            (v) =>
              v.lang.startsWith('en') &&
              /natural|aria|jenny|samantha|google us english|zira|hazel/i.test(v.name)
          ) || available.find((v) => v.lang.startsWith('en'));
        if (preferred) utter.voice = preferred;
        let watchdog: number | null = window.setTimeout(() => {
          isAiSpeakingRef.current = false;
          setIsAiSpeaking(false);
        }, 18000);
        const clearWatchdog = () => {
          if (watchdog !== null) {
            window.clearTimeout(watchdog);
            watchdog = null;
          }
        };
        utter.onstart = () => {
          if (phaseRef.current === 'active') {
            isAiSpeakingRef.current = true;
            setIsAiSpeaking(true);
          }
        };
        utter.onend = () => {
          clearWatchdog();
          isAiSpeakingRef.current = false;
          setIsAiSpeaking(false);
        };
        utter.onerror = () => {
          clearWatchdog();
          isAiSpeakingRef.current = false;
          setIsAiSpeaking(false);
        };
        isAiSpeakingRef.current = true;
        setIsAiSpeaking(true);
        window.speechSynthesis.speak(utter);
      } catch {
        isAiSpeakingRef.current = false;
        setIsAiSpeaking(false);
      }
    },
    [stopSpeechRecognition, ttsEnabled, voiceRate, voices]
  );

  // Ref-backed violation handler (3 Chances -> Terminate after 3rd warning exceeded)
  const handleViolationRef = useRef<(type: AttentionAlert['type'], detail: string) => void>(() => {});
  const issueSoftWarningRef = useRef<(label: string, detail: string) => void>(() => {});

  const terminateForProctoring = useCallback(
    (type: AttentionAlert['type'], detail: string, alertsSnapshot: AttentionAlert[]) => {
      if (phaseRef.current !== 'active' || !interview) return;
      phaseRef.current = 'terminated';
      setPhase('terminated');
      stopAllSpeech();
      stopSpeechRecognition();
      mediaSession.stopAll();
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }

      const reason = `${type} — ${detail} (Exceeded ${MAX_CHANCES} proctoring chances)`;
      setTerminationReason(reason);

      const finalEvals =
        evaluationsRef.current.length > 0
          ? evaluationsRef.current
          : [
              evaluateSingleAnswer(
                currentQuestionTextRef.current,
                currentQuestionTypeRef.current,
                answerTextRef.current,
                interview.requiredSkills,
                true
              ),
            ];

      const report = completeInterviewSession(
        interview.id,
        finalEvals,
        undefined,
        alertsSnapshot,
        reason
      );
      setGeneratedReportId(report.id);
      pushToast('Interview Terminated', reason, 'error');
    },
    [completeInterviewSession, interview, pushToast, stopAllSpeech, stopSpeechRecognition]
  );

  useEffect(() => {
    issueSoftWarningRef.current = (label: string, detail: string) => {
      if (phaseRef.current !== 'active') return;
      const now = Date.now();
      if (now - lastSoftWarningAtRef.current < 20000) return;
      lastSoftWarningAtRef.current = now;
      missStreakRef.current = 0;
      setWarningBanner(`Notice (Not Counted): ${label} — ${detail}`);
      pushToast(`${label} (Not Counted)`, detail, 'info');
    };

    handleViolationRef.current = (type: AttentionAlert['type'], detail: string) => {
      if (phaseRef.current !== 'active') return;
      const now = Date.now();
      // 25-second cooldown + deferred calm baseline re-anchor so a natural shift never drains multiple chances
      if (now - lastStrikeAtRef.current < 25000) return;
      lastStrikeAtRef.current = now;
      missStreakRef.current = 0;
      speechStreakRef.current = 0;
      needsReanchorRef.current = true;
      prevPixelsRef.current = null;

      const nextStrike = strikesRef.current + 1;
      strikesRef.current = nextStrike;

      const alertItem: AttentionAlert = {
        id: `att-${now}`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        type,
        detail: `${detail} (Warning ${Math.min(nextStrike, MAX_CHANCES + 1)}/${MAX_CHANCES})`,
      };
      const updatedAlerts = [alertItem, ...attentionAlertsRef.current];
      setAttentionAlerts(updatedAlerts);

      if (nextStrike <= MAX_CHANCES) {
        setStrikesUsed(nextStrike);
        const remaining = MAX_CHANCES - nextStrike;
        const warnText =
          remaining === 0
            ? `Final Warning (${nextStrike}/${MAX_CHANCES}): ${type}. One more violation will terminate your interview!`
            : `Proctoring Warning ${nextStrike}/${MAX_CHANCES}: ${type}. ${remaining} chance(s) remaining.`;
        setWarningBanner(warnText);
        pushToast(`Warning ${nextStrike} of ${MAX_CHANCES}`, `${type}: ${detail}`, 'warning');
        speakPrompt(
          remaining === 0
            ? `Final proctoring warning. ${type} detected. Next violation will end the interview.`
            : `Proctoring warning ${nextStrike} of ${MAX_CHANCES}. ${type} detected. Please stay focused.`,
          true
        );
      } else {
        setStrikesUsed(MAX_CHANCES);
        terminateForProctoring(type, detail, updatedAlerts);
      }
    };
  }, [pushToast, speakPrompt, terminateForProctoring]);

  const q1SpokenRef = useRef(false);
  const q1RecordedRef = useRef(false);

  // Check live Gemini / OpenAI configuration and top-up background question queue
  useEffect(() => {
    if (!interview) return;
    let active = true;
    void getLlmStatus().then(async (status) => {
      if (!active) return;
      llmStatusRef.current = status;
      if (status.configured && !interview.preloadedQuestions?.length) {
        const generated = await fetchLlmInterviewQuestions(
          interview,
          [...askedTextsRef.current, ...usedInterviewQuestions, ...getGlobalUsedQuestions()],
          14_000
        );
        if (active && generated?.questions?.length) {
          llmQueueRef.current = generated.questions;
        }
      }
    });
    return () => {
      active = false;
    };
  }, [interview, usedInterviewQuestions]);

  // Immediately record Question 1 across both account + browser storage so page refreshes never repeat it
  useEffect(() => {
    if (!interview?.deviceVerified || !firstQuestionText || q1RecordedRef.current) return;
    q1RecordedRef.current = true;
    addGlobalUsedQuestions([firstQuestionText]);
    recordUsedInterviewQuestions([firstQuestionText]);
  }, [firstQuestionText, interview?.deviceVerified, recordUsedInterviewQuestions]);

  // Speak Question 1 once on entry
  useEffect(() => {
    if (!interview?.deviceVerified || !firstQuestionText || q1SpokenRef.current) return;
    const timer = window.setTimeout(() => {
      if (phaseRef.current === 'active' && !q1SpokenRef.current) {
        q1SpokenRef.current = true;
        speakPrompt(`Let's begin your mock interview. ${firstQuestionText}`);
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      stopAllSpeech();
    };
  }, [
    firstQuestionText,
    interview?.deviceVerified,
    speakPrompt,
    stopAllSpeech,
  ]);

  // Attach persistent webcam & screen streams ONCE (StrictMode-safe: never kills fullscreen or streams on remount)
  useEffect(() => {
    if (!interview?.deviceVerified) return;
    let active = true;

    const attachStreams = async () => {
      let camStream = mediaSession.getCamStream();
      if (!camStream || !mediaSession.isCamLive()) {
        try {
          camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          if (!active) return;
          mediaSession.setCamStream(camStream);
        } catch {
          if (active) setCamState('error');
          return;
        }
      }

      const vTrack = camStream.getVideoTracks()[0];
      if (vTrack) {
        vTrack.onended = () => {
          handleViolationRef.current('Camera Disabled', 'Webcam stream stopped during interview.');
        };
      }

      if (videoRef.current) {
        videoRef.current.srcObject = camStream;
        await videoRef.current.play().catch(() => {});
      }
      baselineRef.current = null;
      if (active) setCamState('live');

      const scrStream = mediaSession.getScreenStream();
      if (scrStream && mediaSession.isScreenLive()) {
        setScreenLive(true);
        const sTrack = scrStream.getVideoTracks()[0];
        if (sTrack) {
          sTrack.onended = () => {
            setScreenLive(false);
            handleViolationRef.current('Screen Share Stopped', 'Screen sharing was stopped during interview.');
          };
        }
      } else {
        setScreenLive(false);
      }
    };

    void attachStreams();

    return () => {
      active = false;
    };
  }, [interview?.deviceVerified]);

  // Keep <video> element bound if React re-renders
  useEffect(() => {
    const camStream = mediaSession.getCamStream();
    if (camState === 'live' && videoRef.current && camStream) {
      if (videoRef.current.srcObject !== camStream) {
        videoRef.current.srcObject = camStream;
      }
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => {});
      }
    }
  });

  // 3-second proctoring calibration countdown
  useEffect(() => {
    if (phase !== 'active' || camState !== 'live' || proctoringArmed) return;
    const t = window.setInterval(() => {
      setCalibrationSecs((prev) => {
        if (prev <= 1) {
          setProctoringArmed(true);
          setAttentionStatus('Proctoring Active ✓');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [phase, camState, proctoringArmed]);

  // Speech-Aware Webcam Proctoring:
  // - Ignores blinking & brief downward glances (and typing in answer box)
  // - Staring off-screen WITHOUT talking => Soft Warning only (does NOT reduce chances)
  // - Staring off-screen / deep downward WHILE talking => Counts toward 3 chances
  // - Sustained multiple faces or phone screen glare => Counts toward 3 chances
  useEffect(() => {
    if (phase !== 'active' || camState !== 'live' || !proctoringArmed) return;

    if (!canvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 72;
      canvasRef.current = c;
    }

    // Setup optional Web Audio Analyser to detect whether the candidate is speaking
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let timeData: Uint8Array<ArrayBuffer> | null = null;

    const camStream = mediaSession.getCamStream();
    if (camStream && camStream.getAudioTracks().length > 0) {
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          audioCtx = new AudioCtxCtor();
          const source = audioCtx.createMediaStreamSource(camStream);
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        }
      } catch {
        analyser = null;
      }
    }

    type FaceDetectorCtor = new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
      detect: (img: HTMLVideoElement) => Promise<
        {
          boundingBox: DOMRectReadOnly;
          landmarks?: { type: string; locations: { x: number; y: number }[] }[];
        }[]
      >;
    };

    const FaceDetectorApi = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector;
    const faceDetector = FaceDetectorApi
      ? new FaceDetectorApi({ fastMode: true, maxDetectedFaces: 3 })
      : null;

    const sampleMicTalking = (): boolean => {
      // Never mistake AI TTS speaker bleed for candidate speech
      if (isAiSpeakingRef.current) {
        speechStreakRef.current = 0;
        return false;
      }
      // Check actual spoken voice (live RMS energy or tokens transcribed in the last 1.8s), NOT idle STT state
      let activeSpeech = Date.now() - lastSpokenTokenAtRef.current < 1800;
      if (!activeSpeech && analyser && timeData) {
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const centered = (timeData[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        activeSpeech = rms > 0.048;
      }
      if (activeSpeech) {
        speechStreakRef.current = Math.min(10, speechStreakRef.current + 1);
      } else {
        speechStreakRef.current = Math.max(0, speechStreakRef.current - 1);
      }
      // Sustained talking (~2.8s) rather than ambient sounds or short notifications
      return speechStreakRef.current >= 4;
    };

    const analyzeFrame = async () => {
      if (phaseRef.current !== 'active') return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const isCandidateTalking = sampleMicTalking();
      const isRecentlyTyping = Date.now() - lastTypedAtRef.current < 5000;

      // 1. Native FaceDetector (multi-person + forgiving center zone)
      if (faceDetector) {
        try {
          const faces = await faceDetector.detect(video);
          if (faces.length > 1) {
            missStreakRef.current += 1;
            setAttentionStatus('Alert: Another Person Detected');
            if (missStreakRef.current >= 4) {
              handleViolationRef.current(
                'Multiple Faces',
                `${faces.length} people detected in webcam frame.`
              );
            }
            return;
          }
          if (faces.length === 0) {
            missStreakRef.current += 1;
            setAttentionStatus('Notice: Face Not Centered');
            if (missStreakRef.current >= 15) {
              handleViolationRef.current(
                'No Face Detected',
                'Face left camera view for over 10 seconds.'
              );
            } else if (missStreakRef.current >= 8) {
              issueSoftWarningRef.current(
                'Face Out of Frame',
                'Please stay visible in the webcam frame.'
              );
            }
            return;
          }

          const face = faces[0];
          const cx = (face.boundingBox.x + face.boundingBox.width / 2) / video.videoWidth;
          const cy = (face.boundingBox.y + face.boundingBox.height / 2) / video.videoHeight;

          // Deep sustained downward head drop (ignores blinking, nodding, and normal reading)
          if (cy > 0.82 && !isRecentlyTyping) {
            missStreakRef.current += 1;
            setAttentionStatus(
              isCandidateTalking ? 'Warning: Downward + Speaking' : 'Notice: Looking Down'
            );
            if (missStreakRef.current >= 8) {
              if (isCandidateTalking) {
                handleViolationRef.current(
                  'Possible Phone / Object Motion',
                  'Sustained deep downward posture while speaking.'
                );
              } else {
                issueSoftWarningRef.current(
                  'Looking Downward',
                  'Please keep your eyes near the interview window (not counted).'
                );
              }
            }
            return;
          }

          // Forgiving off-screen zone (> 0.34 from center): count only if staring far aside while speaking
          if (Math.abs(cx - 0.5) > 0.34) {
            missStreakRef.current += 1;
            setAttentionStatus(
              isCandidateTalking ? 'Alert: Staring Away + Talking' : 'Notice: Looking Away (Not Counted)'
            );
            if (missStreakRef.current >= 6) {
              if (isCandidateTalking) {
                handleViolationRef.current(
                  'Face Turned / Looking Away',
                  'Staring noticeably off-screen while speaking.'
                );
              } else {
                issueSoftWarningRef.current(
                  'Looking Away',
                  'Off-screen gaze detected — please look at the camera (warning only, not counted).'
                );
              }
            }
            return;
          }

          missStreakRef.current = 0;
          setAttentionStatus('Proctoring Active ✓');
          return;
        } catch {
          // Fallback to canvas pixel analyzer
        }
      }

      // 2. Canvas Frame Analyzer (forgiving thresholds so lighting/posture/hands don't false-trigger)
      ctx.drawImage(video, 0, 0, 96, 72);
      const img = ctx.getImageData(0, 0, 96, 72).data;
      const prevImg = prevPixelsRef.current;

      let centerLumaSum = 0;
      let centerCount = 0;
      let leftLumaSum = 0;
      let rightLumaSum = 0;
      let sideCount = 0;
      let lowerLumaSum = 0;
      let lowerBrightCoolPixels = 0;
      let lowerMotionSum = 0;
      let lowerCount = 0;
      let skinCenterCount = 0;
      let skinYWeightedSum = 0;

      let outerSkinCount = 0;
      let outerMotionSum = 0;
      let outerCount = 0;

      for (let y = 0; y < 72; y++) {
        for (let x = 0; x < 96; x++) {
          const idx = (y * 96 + x) * 4;
          const r = img[idx];
          const g = img[idx + 1];
          const b = img[idx + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;

          let pixelDiff = 0;
          if (prevImg) {
            pixelDiff =
              (Math.abs(r - prevImg[idx]) +
                Math.abs(g - prevImg[idx + 1]) +
                Math.abs(b - prevImg[idx + 2])) /
              3;
          }

          const isSkinTone =
            r > 60 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 10;

          if (x >= 26 && x <= 70 && y >= 8 && y <= 50) {
            centerLumaSum += luma;
            centerCount++;
            if (isSkinTone) {
              skinCenterCount++;
              skinYWeightedSum += y;
            }
            if (x < 48) {
              leftLumaSum += luma;
              sideCount++;
            } else {
              rightLumaSum += luma;
            }
          }

          if ((x < 24 || x > 72) && y >= 6 && y <= 62) {
            outerCount++;
            if (isSkinTone) outerSkinCount++;
            outerMotionSum += pixelDiff;
          }

          if (x >= 18 && x <= 78 && y >= 40) {
            lowerLumaSum += luma;
            lowerCount++;
            lowerMotionSum += pixelDiff;
            if (luma > 185 && b >= r * 0.92) lowerBrightCoolPixels++;
          }
        }
      }

      prevPixelsRef.current = new Uint8ClampedArray(img);

      const centerLuma = centerLumaSum / Math.max(1, centerCount);
      const lrBalance = (leftLumaSum - rightLumaSum) / Math.max(1, sideCount);
      const lowerLuma = lowerLumaSum / Math.max(1, lowerCount);
      const skinCenterRatio = skinCenterCount / Math.max(1, centerCount);
      const skinCentroidY =
        skinCenterCount > 0 ? skinYWeightedSum / skinCenterCount : 28;
      const outerSkinRatio = outerSkinCount / Math.max(1, outerCount);
      const outerMotionAvg = outerMotionSum / Math.max(1, outerCount);
      const lowerMotionAvg = lowerMotionSum / Math.max(1, lowerCount);
      const coolScreenRatio = lowerBrightCoolPixels / Math.max(1, lowerCount);

      if (!baselineRef.current || needsReanchorRef.current) {
        const isCalmCentered =
          lowerMotionAvg < 5 && outerMotionAvg < 5 && skinCenterRatio > 0.08;
        if (!baselineRef.current || isCalmCentered) {
          baselineRef.current = {
            centerLuma,
            lrBalance,
            lowerLuma,
            skinCenterRatio,
            skinCentroidY,
            outerSkinRatio,
          };
          needsReanchorRef.current = false;
        }
        return;
      }

      const base = baselineRef.current;
      const lumaShift = Math.abs(centerLuma - base.centerLuma);
      const balanceShift = Math.abs(lrBalance - base.lrBalance);
      const lowerLumaDelta = Math.abs(lowerLuma - base.lowerLuma);
      const pitchDrop = skinCentroidY - base.skinCentroidY;
      const skinDrop =
        base.skinCenterRatio > 0.1 && skinCenterRatio < base.skinCenterRatio * 0.22;
      const outerPersonJump = outerSkinRatio - base.outerSkinRatio;

      // 1. Unmistakable second person in outer frame (ignores normal hands/gestures)
      if (outerPersonJump > 0.22 && outerMotionAvg > 28 && outerSkinRatio > 0.14) {
        missStreakRef.current += 1;
        setAttentionStatus('Alert: Another Person in Frame');
        if (missStreakRef.current >= 8) {
          handleViolationRef.current(
            'Multiple Faces',
            'Another person detected entering camera view.'
          );
        }
        return;
      }

      // 2. Strong phone screen glare OR very deep downward speaking
      if (
        coolScreenRatio > 0.45 ||
        (!isRecentlyTyping &&
          pitchDrop > 20 &&
          lowerMotionAvg > 22 &&
          lowerLumaDelta > 28)
      ) {
        missStreakRef.current += 1;
        setAttentionStatus(
          isCandidateTalking || coolScreenRatio > 0.45
            ? 'Warning: Possible Mobile Use'
            : 'Notice: Downward Look'
        );
        if (missStreakRef.current >= 8) {
          if (coolScreenRatio > 0.45 || isCandidateTalking) {
            handleViolationRef.current(
              'Possible Phone / Object Motion',
              coolScreenRatio > 0.45
                ? 'Detected sustained bright mobile/device glare in frame.'
                : 'Looking deeply downward while speaking.'
            );
          } else {
            issueSoftWarningRef.current(
              'Downward Posture',
              'Please keep your head centered toward the camera (not counted).'
            );
          }
        }
        return;
      }

      // 3. Large head turn / leaving seat: strike ONLY if speaking while off-screen; soft notice if silent
      if (skinDrop || balanceShift > 64 || lumaShift > 70) {
        missStreakRef.current += 1;
        setAttentionStatus(
          isCandidateTalking ? 'Alert: Staring Away + Talking' : 'Notice: Looking Away (Not Counted)'
        );
        if (missStreakRef.current >= 6) {
          if (isCandidateTalking) {
            handleViolationRef.current(
              skinDrop ? 'No Face Detected' : 'Face Turned / Looking Away',
              'Looked noticeably off-screen while speaking.'
            );
          } else {
            issueSoftWarningRef.current(
              'Looking Away',
              'Off-screen gaze detected — please face the screen (warning only, not counted).'
            );
          }
        }
        return;
      }

      missStreakRef.current = 0;
      setAttentionStatus('Proctoring Active ✓');
    };

    const interval = window.setInterval(() => {
      void analyzeFrame();
    }, 700);

    return () => {
      window.clearInterval(interval);
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [phase, camState, proctoringArmed]);

  // Debounced Tab Switch, Window Blur, & Fullscreen Exit monitoring (prevents brief OS notifications from triggering)
  useEffect(() => {
    if (phase !== 'active' || !proctoringArmed) return;

    let visTimer: number | null = null;
    let blurTimer: number | null = null;

    const onVis = () => {
      if (document.hidden) {
        if (visTimer) window.clearTimeout(visTimer);
        visTimer = window.setTimeout(() => {
          if (document.hidden && phaseRef.current === 'active') {
            handleViolationRef.current('Tab Switch', 'Switched browser tabs during proctored interview.');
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
        if (!document.hasFocus() && phaseRef.current === 'active') {
          handleViolationRef.current('Tab Switch', 'Interview window lost focus for over 4 seconds.');
        }
      }, 4000);
    };

    const onFocus = () => {
      if (blurTimer) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
    };

    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        issueSoftWarningRef.current(
          'Full-Screen Exited',
          'Please click Enter Full-Screen above to restore full-screen mode (not counted).'
        );
      }
    };

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      if (visTimer) window.clearTimeout(visTimer);
      if (blurTimer) window.clearTimeout(blurTimer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [phase, proctoringArmed]);

  const addCaption = useCallback((speaker: 'AI' | 'Candidate', text: string) => {
    setCaptions((prev) => [
      ...prev,
      {
        id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        speaker,
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, []);

  const finishInterview = useCallback(
    (finalEvals: QuestionEvaluation[], conclusionReason?: string) => {
      if (phaseRef.current !== 'active' || !interview) return;
      phaseRef.current = 'completed';
      setPhase('completed');
      stopAllSpeech();
      stopSpeechRecognition();
      mediaSession.stopAll();
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }

      const evalsToSave =
        finalEvals.length > 0
          ? finalEvals
          : [
              evaluateSingleAnswer(
                currentQuestionTextRef.current,
                currentQuestionTypeRef.current,
                answerTextRef.current,
                interview.requiredSkills,
                !answerTextRef.current.trim()
              ),
            ];
      const report = completeInterviewSession(
        interview.id,
        evalsToSave,
        undefined,
        attentionAlertsRef.current
      );
      setGeneratedReportId(report.id);

      pushToast(
        interview.assessmentMode !== 'interview_plus_coding'
          ? `Interview completed (${report.overallScore}%)`
          : 'Video Q&A complete — proceed to coding',
        conclusionReason || 'Your performance report is ready.',
        'success'
      );
    },
    [completeInterviewSession, interview, pushToast, stopAllSpeech, stopSpeechRecognition]
  );

  const advanceQuestion = useCallback(
    async (updatedEvals: QuestionEvaluation[]) => {
      if (!interview || phaseRef.current !== 'active') {
        isAdvancingRef.current = false;
        setIsAdvancingQuestion(false);
        return;
      }

      try {
        const conclusion = shouldConcludeInterview(
          updatedEvals,
          interview.durationMinutes,
          secondsLeftRef.current
        );
        if (conclusion.conclude) {
          finishInterview(updatedEvals, conclusion.reason);
          return;
        }

        const allPriorUsed = Array.from(
          new Set([
            ...askedTextsRef.current,
            ...usedInterviewQuestions,
            ...getGlobalUsedQuestions(),
          ])
        );
        const priorNormSet = new Set(
          allPriorUsed.map((q) => q.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim())
        );

        let nextDecision = null;
        const lastEval = updatedEvals[updatedEvals.length - 1];

        if (llmStatusRef.current.configured) {
          const llmNext = await fetchLlmAdaptiveNextQuestion({
            interview,
            lastEval,
            conversationHistory: updatedEvals.slice(-6).map((ev) => ({
              question: ev.question,
              answer: ev.skipped ? '(skipped)' : ev.candidateAnswer,
            })),
            askedQuestions: allPriorUsed,
            consecutiveFollowUps: consecutiveFollowUpsRef.current,
            currentTopic: currentFocusTopicRef.current,
            timeoutMs: 12_000,
          });
          if (llmNext?.decision?.text) {
            const candidateNorm = llmNext.decision.rawQuestion
              .toLowerCase()
              .replace(/[^a-z0-9\s]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            if (!priorNormSet.has(candidateNorm)) {
              nextDecision = llmNext.decision;
            }
          }

          if (!nextDecision && llmQueueRef.current.length > 0) {
            const queuedIdx = llmQueueRef.current.findIndex(
              (q) =>
                !priorNormSet.has(
                  q.text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
                )
            );
            if (queuedIdx !== -1) {
              const queuedItem = llmQueueRef.current.splice(queuedIdx, 1)[0];
              const syncedQueuedTopic = deriveQuestionTopic(queuedItem.text, queuedItem.focusTopic);
              nextDecision = {
                text: queuedItem.text,
                rawQuestion: queuedItem.text,
                type: queuedItem.type,
                focusTopic: syncedQueuedTopic,
                interviewerFocus: `Evaluating ${syncedQueuedTopic}`,
              };
            }
          }
        }

        if (!nextDecision) {
          nextDecision = generateAdaptiveNextQuestion(
            interview,
            updatedEvals,
            baseQuestions,
            askedTextsRef.current,
            consecutiveFollowUpsRef.current,
            allPriorUsed
          );
        }

        if (phaseRef.current !== 'active') return;

        consecutiveFollowUpsRef.current =
          nextDecision.type === 'Follow-up' ? consecutiveFollowUpsRef.current + 1 : 0;

        const syncedTopic = deriveQuestionTopic(
          nextDecision.rawQuestion || nextDecision.text,
          nextDecision.focusTopic
        );

        const updatedAsked = [
          ...askedTextsRef.current,
          nextDecision.text,
          nextDecision.rawQuestion,
        ];
        askedTextsRef.current = updatedAsked;
        addGlobalUsedQuestions([nextDecision.rawQuestion, nextDecision.text]);
        recordUsedInterviewQuestions([nextDecision.rawQuestion, nextDecision.text]);

        // Clear previous answer & re-arm the wait timer for the new question
        answerStartedRef.current = false;
        setAnswerStarted(false);
        setGapCountdown(null);
        interimSpeechRef.current = '';
        setInterimSpeech('');
        answerTextRef.current = '';
        setAnswerText('');

        setQuestionIndex((prev) => prev + 1);
        setCurrentQuestionType(nextDecision.type);
        setCurrentFocusTopic(syncedTopic);
        setCurrentQuestionText(nextDecision.text);
        setInterviewerFocus(nextDecision.interviewerFocus);
        setQuestionSecondsLeft(answerWaitLimit);

        addCaption('AI', nextDecision.text);
        speakPrompt(nextDecision.text);
      } finally {
        isAdvancingRef.current = false;
        setIsAdvancingQuestion(false);
      }
    },
    [
      addCaption,
      answerWaitLimit,
      baseQuestions,
      finishInterview,
      interview,
      recordUsedInterviewQuestions,
      speakPrompt,
      usedInterviewQuestions,
    ]
  );

  const commitCurrentAnswer = useCallback(
    (isAutoTimeout = false, labelNote?: string) => {
      if (!interview || phaseRef.current !== 'active' || isAdvancingRef.current) return;
      isAdvancingRef.current = true;
      setIsAdvancingQuestion(true);
      stopSpeechRecognition();

      const combinedRaw = [answerTextRef.current, interimSpeechRef.current]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' ')
        .trim();

      const evalItem = evaluateSingleAnswer(
        currentQuestionTextRef.current,
        currentQuestionTypeRef.current,
        isAutoTimeout ? '' : combinedRaw,
        interview.requiredSkills,
        isAutoTimeout || !combinedRaw
      );

      const updatedEvals = [...evaluationsRef.current, evalItem];
      evaluationsRef.current = updatedEvals;
      setEvaluations(updatedEvals);

      addCaption(
        'Candidate',
        isAutoTimeout
          ? labelNote || '(No answer within limit — auto-skipped, 0 pts)'
          : combinedRaw || '(No spoken/typed answer recorded — 0 pts)'
      );

      void advanceQuestion(updatedEvals);
    },
    [addCaption, advanceQuestion, interview, stopSpeechRecognition]
  );

  const commitCurrentAnswerRef = useRef(commitCurrentAnswer);
  useEffect(() => {
    commitCurrentAnswerRef.current = commitCurrentAnswer;
  }, [commitCurrentAnswer]);

  const startSpeechRecognitionRef = useRef<() => void>(() => {});

  // Continuous Hands-Free SpeechRecognition (runs whenever AI is NOT speaking and mic is enabled)
  const startSpeechRecognition = useCallback(() => {
    if (
      phaseRef.current !== 'active' ||
      !micEnabledRef.current ||
      isAiSpeakingRef.current ||
      interview?.accommodations?.textOnlyResponses
    ) {
      return;
    }
    if (speechRecRef.current) return;

    const Win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SR = Win.SpeechRecognition || Win.webkitSpeechRecognition;
    if (!SR) return;

    try {
      const recognition = new SR();
      recognition.lang = 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        if (phaseRef.current !== 'active' || isAiSpeakingRef.current) return;
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const t = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalChunk += `${t} `;
          } else {
            interimChunk += t;
          }
        }

        const cleanInterim = interimChunk.trim();
        interimSpeechRef.current = cleanInterim;
        setInterimSpeech(cleanInterim);

        const cleanFinal = finalChunk.trim();
        if (cleanFinal) {
          const nextCombined = answerTextRef.current
            ? `${answerTextRef.current.trim()} ${cleanFinal}`
            : cleanFinal;
          answerTextRef.current = nextCombined;
          setAnswerText(nextCombined);
          interimSpeechRef.current = '';
          setInterimSpeech('');
        }

        if (cleanInterim || cleanFinal) {
          lastSpokenTokenAtRef.current = Date.now();
          markAnswerActivity();
        }
      };

      recognition.onerror = (ev) => {
        // Ignore harmless 'no-speech' / 'aborted' states so auto-restart keeps listening smoothly
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          setIsListeningSpeech(false);
        }
      };

      recognition.onend = () => {
        speechRecRef.current = null;
        setIsListeningSpeech(false);
        if (
          phaseRef.current === 'active' &&
          micEnabledRef.current &&
          !isAiSpeakingRef.current &&
          !interview?.accommodations?.textOnlyResponses
        ) {
          speechRestartTimerRef.current = window.setTimeout(() => {
            speechRestartTimerRef.current = null;
            startSpeechRecognitionRef.current();
          }, 250);
        }
      };

      speechRecRef.current = recognition;
      setIsListeningSpeech(true);
      recognition.start();
    } catch {
      speechRecRef.current = null;
      setIsListeningSpeech(false);
    }
  }, [interview?.accommodations?.textOnlyResponses, markAnswerActivity]);

  useEffect(() => {
    startSpeechRecognitionRef.current = startSpeechRecognition;
  }, [startSpeechRecognition]);

  // Keep SpeechRecognition synced with AI speaking & Mic state
  useEffect(() => {
    if (
      phase === 'active' &&
      camState === 'live' &&
      micEnabled &&
      !isAiSpeaking &&
      !interview?.accommodations?.textOnlyResponses
    ) {
      startSpeechRecognition();
    } else {
      stopSpeechRecognition();
    }
    return () => {
      stopSpeechRecognition();
    };
  }, [
    camState,
    interview?.accommodations?.textOnlyResponses,
    isAiSpeaking,
    micEnabled,
    phase,
    startSpeechRecognition,
    stopSpeechRecognition,
  ]);

  // Live Vocal Onset & Silence Gap Detector (closes timer once user starts answering; moves to next Q after pause gap)
  useEffect(() => {
    if (phase !== 'active' || camState !== 'live') return;

    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let timeData: Uint8Array<ArrayBuffer> | null = null;

    const camStream = mediaSession.getCamStream();
    if (camStream && camStream.getAudioTracks().length > 0) {
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          audioCtx = new AudioCtxCtor();
          const source = audioCtx.createMediaStreamSource(camStream);
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        }
      } catch {
        analyser = null;
      }
    }

    let vocalFrames = 0;

    const gapInterval = window.setInterval(() => {
      if (phaseRef.current !== 'active') return;

      // 1. Detect spoken onset or ongoing speech via Mic RMS while Aria isn't talking
      if (!isAiSpeakingRef.current && micEnabledRef.current && analyser && timeData) {
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const centered = (timeData[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        if (rms > 0.032) {
          vocalFrames += 1;
          if (vocalFrames >= 2) {
            markAnswerActivity();
          }
        } else {
          vocalFrames = 0;
        }
      }

      // 2. If candidate HAS started answering, monitor silence/inactivity gap -> auto-advance!
      if (answerStartedRef.current && !isAiSpeakingRef.current) {
        const silenceMs = Date.now() - lastAnswerActivityAtRef.current;
        if (silenceMs >= GAP_AUTO_NEXT_MS) {
          setGapCountdown(null);
          commitCurrentAnswerRef.current(false);
        } else if (silenceMs >= 2500) {
          setGapCountdown(Math.max(1, Math.ceil((GAP_AUTO_NEXT_MS - silenceMs) / 1000)));
        } else {
          setGapCountdown(null);
        }
      }
    }, 350);

    return () => {
      window.clearInterval(gapInterval);
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [camState, markAnswerActivity, phase]);

  // Overall clock + Response wait countdown (only counts down BEFORE answer starts, & pauses while Aria speaks)
  useEffect(() => {
    if (phase !== 'active') return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      if (!isAiSpeakingRef.current && !answerStartedRef.current) {
        setQuestionSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase]);

  // Auto-skip immediately if no answer came within the response wait limit
  useEffect(() => {
    if (phase !== 'active' || answerStarted || isAiSpeaking || questionSecondsLeft !== 0) return;
    commitCurrentAnswerRef.current(
      true,
      '(No answer received within time limit — auto-skipped, 0 pts)'
    );
  }, [answerStarted, isAiSpeaking, phase, questionSecondsLeft]);

  if (!interview) {
    return <Navigate to="/candidate/practice" replace />;
  }

  if (!interview.deviceVerified && phase === 'active') {
    return <Navigate to={`/interview/${interview.id}/waiting-room`} replace />;
  }

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleToggleSpeechRecognition = () => {
    const Win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    if (!(Win.SpeechRecognition || Win.webkitSpeechRecognition)) {
      pushToast(
        'Live voice transcription unavailable',
        'Use Chrome or Edge for automatic voice-to-text, or type your response.',
        'info'
      );
      return;
    }
    if (isListeningSpeech) {
      setMicEnabled(false);
      stopSpeechRecognition();
    } else {
      setMicEnabled(true);
      micEnabledRef.current = true;
      startSpeechRecognition();
    }
  };

  const handleSubmitAnswer = () => {
    const combinedRaw = [answerTextRef.current, interimSpeechRef.current]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' ')
      .trim();
    if (!combinedRaw) {
      pushToast('Empty answer', 'Speak/type your answer or click "Skip Question".', 'warning');
      return;
    }
    commitCurrentAnswer(false);
  };

  const handleSkipQuestion = () => {
    commitCurrentAnswer(true, '(Question skipped — 0 pts)');
  };

  const handlePasteBlocked = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    pushToast('Paste Disabled', 'Copy/Paste is disabled during proctored interviews.', 'warning');
    if (pasted.length > 40 && proctoringArmed) {
      handleViolationRef.current(
        'External Paste Detected',
        `Attempted to paste ${pasted.length} characters into answer field.`
      );
    }
  };

  const hasCodingStep = interview.assessmentMode === 'interview_plus_coding';
  const qProgressPct = answerStarted
    ? 100
    : Math.round((questionSecondsLeft / Math.max(1, answerWaitLimit)) * 100);
  const chancesLeft = Math.max(0, MAX_CHANCES - strikesUsed);

  return (
    <div className="flex min-h-dvh flex-col bg-[#080D1A] text-[#F8FAFC]">
      <header className="border-b border-white/10 bg-[#10182B]/90 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Badge variant={phase === 'terminated' ? 'error' : 'cyan'}>
              <Wifi className="h-3.5 w-3.5" />
              {phase === 'terminated'
                ? 'Proctoring Stopped'
                : phase === 'completed'
                ? 'Completed'
                : 'Proctored Live Session'}
            </Badge>
            <div>
              <p className="text-sm font-bold text-[#F8FAFC]">
                AI Mock Interview — {interview.interviewType}
              </p>
              <p className="text-xs text-[#94A3B8]">
                {interview.experienceLevel} • Adaptive Session
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {phase === 'active' && (
              <Badge variant={chancesLeft === 3 ? 'success' : chancesLeft === 1 ? 'error' : 'warning'}>
                <ShieldAlert className="h-3 w-3" />
                Chances Left: {chancesLeft}/{MAX_CHANCES}
              </Badge>
            )}
            {phase === 'active' && !isFullscreen && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
              >
                Enter Full-Screen
              </Button>
            )}
            <Badge variant="purple">
              Question {questionIndex + 1} • {interview.durationMinutes}m Session
            </Badge>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080D1A] px-3 py-1.5 font-mono text-sm font-semibold text-[#22D3EE]">
              <Clock className="h-4 w-4" />
              {formatTimer(secondsLeft)}
            </div>
            {phase === 'active' && (
              <Button size="sm" variant="danger" onClick={() => setEndConfirmOpen(true)}>
                <PhoneOff className="h-4 w-4" />
                End Interview
              </Button>
            )}
          </div>
        </div>
      </header>

      {phase === 'active' && !isFullscreen && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-[#F59E0B]/40 bg-[#F59E0B]/15 px-4 py-2 text-xs text-[#FDE68A]">
          <span>
            Full-screen mode is required during the interview. Click to restore full-screen mode.
          </span>
          <Button
            size="sm"
            variant="primary"
            onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
          >
            Enter Full-Screen Mode
          </Button>
        </div>
      )}

      {phase === 'active' && !proctoringArmed && camState === 'live' && (
        <div className="border-b border-[#22D3EE]/30 bg-[#22D3EE]/10 px-4 py-2 text-center text-xs text-[#67E8F9]">
          Proctoring calibrating in {calibrationSecs}s — look straight at camera, keep screen shared &amp; stay in full-screen.
        </div>
      )}

      {warningBanner && phase === 'active' && (
        <div
          className={`border-b px-4 py-2.5 text-xs ${
            warningBanner.startsWith('Notice (Not Counted)')
              ? 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#A5F3FC]'
              : 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FCD34D]'
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {warningBanner}
            </span>
            <div className="flex items-center gap-2">
              {!isFullscreen && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}
                >
                  <Maximize2 className="h-3 w-3" />
                  Re-enter Full-Screen
                </Button>
              )}
              <button
                type="button"
                onClick={() => setWarningBanner(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        {phase === 'terminated' ? (
          <GlassCard className="mx-auto my-auto max-w-xl border-[#EF4444]/40 p-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EF4444]/15 text-[#EF4444]">
              <AlertOctagon className="h-9 w-9" />
            </div>
            <Badge variant="error" className="mt-4">
              Terminated After Exceeding {MAX_CHANCES} Proctoring Chances
            </Badge>
            <h1 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-bold text-[#F8FAFC]">
              Session Ended Automatically
            </h1>
            <p className="mt-2 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3.5 text-sm text-[#FCA5A5]">
              {terminationReason}
            </p>
            <p className="mt-3 text-xs text-[#94A3B8]">
              All 3 proctoring chances were exhausted. Camera, microphone, screen share, and AI voice
              have been turned off, and your session report has been generated.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button
                size="lg"
                onClick={() =>
                  navigate(`/candidate/reports/${generatedReportId ?? `rep-${interview.id}`}`)
                }
              >
                View Session Report
              </Button>
              <Button variant="secondary" onClick={() => navigate('/candidate/practice')}>
                Start New Mock Interview
              </Button>
            </div>
          </GlassCard>
        ) : phase === 'completed' ? (
          <GlassCard glow className="mx-auto my-auto max-w-xl p-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#22C55E]/15 text-[#22C55E]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-bold">
              {interview.companyName} Mock Interview Complete
            </h1>
            <p className="mt-2 text-sm text-[#94A3B8]">
              Evaluated {evaluations.length} prompt(s) for {interview.experienceLevel}. Voice-over,
              webcam, and screen sharing have stopped cleanly.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              {hasCodingStep ? (
                <Button size="lg" onClick={() => navigate(`/interview/${interview.id}/coding`)}>
                  <Code2 className="h-4 w-4" />
                  Continue to Live Coding Round
                </Button>
              ) : (
                <Button
                  size="lg"
                  onClick={() =>
                    navigate(`/candidate/reports/${generatedReportId ?? `rep-${interview.id}`}`)
                  }
                >
                  <Sparkles className="h-4 w-4" />
                  View Detailed Performance Report
                </Button>
              )}
              <Button variant="secondary" onClick={() => navigate('/candidate')}>
                Return to Overview
              </Button>
            </div>
          </GlassCard>
        ) : (
          <div className="grid flex-1 gap-5 lg:grid-cols-12">
            <div className="flex flex-col gap-5 lg:col-span-8">
              <div className="grid gap-4 sm:grid-cols-2">
                {/* AI Interviewer Avatar */}
                <GlassCard glow className="relative flex aspect-video flex-col items-center justify-center p-5 text-center">
                  <div className="relative flex h-20 w-20 items-center justify-center">
                    {isAiSpeaking && (
                      <span className="animate-pulse-ring absolute inset-0 rounded-full border-2 border-[#22D3EE]" />
                    )}
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#3B82F6] shadow-lg shadow-purple-500/40">
                      <Bot className="h-8 w-8 text-white" />
                    </div>
                  </div>
                  <p className="mt-3 text-sm font-bold text-[#F8FAFC]">Aria • AI Interviewer</p>
                  <p className="mt-0.5 text-xs text-[#22D3EE]">
                    {isAiSpeaking
                      ? 'Asking question aloud...'
                      : isListeningSpeech
                      ? 'Listening live to your answer...'
                      : micEnabled
                      ? 'Ready — speak or type your reasoning'
                      : 'Microphone muted'}
                  </p>
                  <div className="mt-2 rounded-lg border border-white/10 bg-[#080D1A]/75 px-2.5 py-1 text-[10px] text-[#C4B5FD]">
                    {interviewerFocus}
                  </div>
                  <div className="absolute right-3 top-3">
                    <Badge variant={isAiSpeaking ? 'cyan' : 'purple'}>
                      {isAiSpeaking ? 'Speaking' : 'AI Interviewer'}
                    </Badge>
                  </div>
                </GlassCard>

                {/* Candidate Webcam (Persistent across all questions!) */}
                <GlassCard className="relative flex aspect-video items-center justify-center overflow-hidden bg-[#080D1A]">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    onLoadedMetadata={(e) => {
                      void e.currentTarget.play().catch(() => {});
                    }}
                    className={`h-full w-full scale-x-[-1] object-cover transition-opacity duration-200 ${
                      camState === 'live' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  {camState !== 'live' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                      <p className="text-xs font-medium text-[#F8FAFC]">Connecting webcam...</p>
                    </div>
                  )}

                  {camState === 'live' && (
                    <div className="absolute left-3 top-3 flex items-center gap-2">
                      <Badge
                        variant={
                          attentionStatus.includes('Alert')
                            ? 'error'
                            : attentionStatus.includes('Warning') || attentionStatus.includes('Notice')
                            ? 'warning'
                            : proctoringArmed
                            ? 'success'
                            : 'cyan'
                        }
                      >
                        <Eye className="h-3 w-3" />
                        {attentionStatus}
                      </Badge>
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
                    <Badge variant={screenLive ? 'success' : 'error'}>
                      <Monitor className="h-3 w-3" />
                      {screenLive ? 'Screen Shared' : 'Screen Off'}
                    </Badge>
                    <Badge variant={isFullscreen ? 'success' : 'warning'}>
                      <Maximize2 className="h-3 w-3" />
                      {isFullscreen ? 'Full-Screen' : 'Windowed'}
                    </Badge>
                  </div>
                </GlassCard>
              </div>

              {/* Active Question Card */}
              <GlassCard className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={currentQuestionType === 'Follow-up' ? 'purple' : 'cyan'}>
                      {currentQuestionType} Question #{questionIndex + 1}
                    </Badge>
                    <Badge variant="blue">
                      {currentFocusTopic}
                    </Badge>
                    <Badge
                      variant={
                        answerStarted
                          ? gapCountdown !== null
                            ? 'warning'
                            : 'success'
                          : isAiSpeaking
                          ? 'cyan'
                          : questionSecondsLeft <= 10
                          ? 'error'
                          : 'neutral'
                      }
                    >
                      <Timer className="h-3 w-3" />
                      {answerStarted
                        ? gapCountdown !== null
                          ? `Pause detected — next Q in ${gapCountdown}s`
                          : 'Answering • Wait timer closed ✓'
                        : isAiSpeaking
                        ? 'Aria reading question...'
                        : `Reply within: ${questionSecondsLeft}s`}
                    </Badge>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => speakPrompt(currentQuestionText, true)}
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#22D3EE]" />
                    {isAiSpeaking ? 'Speaking...' : 'Play / Replay Voice'}
                  </Button>
                </div>

                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all duration-700 ${
                      answerStarted
                        ? gapCountdown !== null
                          ? 'bg-[#F59E0B]'
                          : 'bg-[#22C55E]'
                        : questionSecondsLeft <= 10
                        ? 'bg-[#EF4444]'
                        : 'bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, qProgressPct))}%` }}
                  />
                </div>

                {answerStarted && gapCountdown !== null && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-4 py-2 text-xs text-[#FDE68A]">
                    <span className="font-medium">
                      Silent gap detected — advancing to next adaptive question in {gapCountdown}s (keep speaking or typing to continue).
                    </span>
                  </div>
                )}

                <p
                  aria-live={interview.accommodations?.screenReaderOptimized ? 'polite' : 'off'}
                  onCopy={(e) => e.preventDefault()}
                  onCut={(e) => e.preventDefault()}
                  onContextMenu={(e) => e.preventDefault()}
                  className="mt-3 select-none text-base font-medium leading-relaxed text-[#F8FAFC] sm:text-lg"
                >
                  {currentQuestionText}
                </p>

                <div className="mt-4 space-y-3">
                  <textarea
                    rows={4}
                    value={answerText}
                    onChange={(e) => {
                      lastTypedAtRef.current = Date.now();
                      answerTextRef.current = e.target.value;
                      setAnswerText(e.target.value);
                      if (e.target.value.trim()) {
                        markAnswerActivity();
                      }
                    }}
                    onPaste={handlePasteBlocked}
                    onCopy={(e) => {
                      e.preventDefault();
                      pushToast('Copy Disabled', 'Copy/Paste is disabled during the interview.', 'warning');
                    }}
                    onCut={(e) => e.preventDefault()}
                    onContextMenu={(e) => e.preventDefault()}
                    placeholder={
                      isListeningSpeech
                        ? 'Speak naturally into your mic (auto-transcribing live)... or type here'
                        : 'Speak into your mic or type your answer...'
                    }
                    className="w-full resize-y rounded-xl border border-white/15 bg-[#080D1A]/85 p-3.5 text-sm text-[#F8FAFC] outline-none focus:border-[#8B5CF6]"
                  />

                  {interimSpeech && (
                    <div className="rounded-xl border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3.5 py-2 text-xs text-[#A5F3FC]">
                      <span className="font-semibold text-[#22D3EE]">Hearing live: </span>
                      {interimSpeech}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      {!interview.accommodations?.textOnlyResponses && (
                        <Button
                          size="sm"
                          variant={isListeningSpeech ? 'secondary' : 'danger'}
                          onClick={handleToggleSpeechRecognition}
                        >
                          <Mic className={`h-4 w-4 ${isListeningSpeech ? 'text-[#22C55E]' : ''}`} />
                          {isListeningSpeech ? 'Auto-Listening Active' : 'Resume Auto-Listen'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isAdvancingQuestion}
                        onClick={handleSkipQuestion}
                      >
                        <SkipForward className="h-4 w-4" />
                        {isAdvancingQuestion ? 'Generating Next...' : 'Skip Question (0 pts)'}
                      </Button>
                    </div>

                    <Button disabled={isAdvancingQuestion} onClick={handleSubmitAnswer}>
                      <Send className="h-4 w-4" />
                      {isAdvancingQuestion ? 'Generating Next Question...' : 'Submit & Next Question'}
                    </Button>
                  </div>
                </div>
              </GlassCard>

              {/* Controls Bar */}
              <GlassCard className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={micEnabled ? 'secondary' : 'danger'}
                    onClick={() => setMicEnabled((v) => !v)}
                  >
                    {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                    {micEnabled ? 'Mute Mic' : 'Unmute Mic'}
                  </Button>
                  <Button
                    size="sm"
                    variant={ttsEnabled ? 'secondary' : 'danger'}
                    onClick={() => {
                      const next = !ttsEnabled;
                      setTtsEnabled(next);
                      if (!next) stopAllSpeech();
                    }}
                  >
                    {ttsEnabled ? (
                      <Volume2 className="h-4 w-4 text-[#22D3EE]" />
                    ) : (
                      <VolumeX className="h-4 w-4" />
                    )}
                    {ttsEnabled ? 'AI Voice On' : 'AI Voice Muted'}
                  </Button>
                  <Badge variant="warning">
                    <ShieldAlert className="h-3 w-3" />
                    3-Chance Proctoring Active
                  </Badge>
                </div>

                <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                  <span>Speed:</span>
                  <select
                    aria-label="Voice speed"
                    value={voiceRate}
                    onChange={(e) => setVoiceRate(Number(e.target.value))}
                    className="rounded-lg border border-white/15 bg-[#080D1A] px-2 py-1 text-xs text-[#F8FAFC]"
                  >
                    <option value={0.9}>0.9x</option>
                    <option value={1}>1.0x</option>
                    <option value={1.15}>1.15x</option>
                  </select>
                </div>
              </GlassCard>
            </div>

            <GlassCard className="flex flex-col justify-between p-5 lg:col-span-4">
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-sm font-semibold text-[#F8FAFC]">Live Captions &amp; Alerts</h2>
                  <Badge variant="cyan">Runs for {interview.durationMinutes}m (Stops at 5 if unanswered)</Badge>
                </div>
                <div className="mt-3 max-h-[340px] space-y-3 overflow-y-auto pr-1">
                  {captions.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-xl border p-3 text-xs leading-relaxed ${
                        c.speaker === 'AI'
                          ? 'border-[#8B5CF6]/25 bg-[#8B5CF6]/10 text-[#F8FAFC]'
                          : 'border-white/10 bg-[#080D1A]/75 text-[#94A3B8]'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase">
                        <span className={c.speaker === 'AI' ? 'text-[#C4B5FD]' : 'text-[#22D3EE]'}>
                          {c.speaker === 'AI' ? 'Aria (AI)' : interview.candidateName}
                        </span>
                        <span className="text-[#94A3B8]">{c.timestamp}</span>
                      </div>
                      {c.text}
                    </div>
                  ))}
                </div>

                {attentionAlerts.length > 0 && (
                  <div className="mt-4 border-t border-white/10 pt-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase text-[#F59E0B]">
                      Proctoring Strikes ({strikesUsed}/{MAX_CHANCES})
                    </p>
                    <div className="max-h-32 space-y-1.5 overflow-y-auto">
                      {attentionAlerts.slice(0, 4).map((a) => (
                        <div
                          key={a.id}
                          className="rounded-lg border border-[#F59E0B]/25 bg-[#F59E0B]/10 px-2.5 py-1.5 text-[11px] text-[#FCD34D]"
                        >
                          <strong>{a.type}</strong> — {a.detail}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3 text-[11px] text-[#94A3B8]">
                Mode:{' '}
                <strong className="text-white">
                  {hasCodingStep ? 'Voice Q&A → Live Coding' : 'Proctored Mock Interview'}
                </strong>
              </div>
            </GlassCard>
          </div>
        )}
      </main>

      <ModalDialog
        open={endConfirmOpen}
        onClose={() => setEndConfirmOpen(false)}
        title="Finish Mock Interview Early?"
        subtitle="We will evaluate all answers submitted so far and stop AI voice output immediately."
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={() => setEndConfirmOpen(false)}>
            Continue Interview
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setEndConfirmOpen(false);
              finishInterview(evaluations);
            }}
          >
            Finish &amp; Generate Report
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
