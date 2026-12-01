import {
  Accessibility,
  AlertOctagon,
  ArrowLeft,
  Camera,
  Code2,
  Maximize2,
  Mic,
  Monitor,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { GlassCard } from '../../components/ui/GlassCard';
import { Logo } from '../../components/ui/Logo';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { useApp } from '../../context/AppContext';
import type { AccommodationSettings } from '../../types';
import { fetchLlmInterviewQuestions, getLlmStatus } from '../../utils/llmQuestionClient';
import { mediaSession } from '../../utils/mediaSession';

export function InterviewWaitingRoom() {
  const { id } = useParams();
  const {
    interviews,
    settings,
    usedInterviewQuestions,
    saveAccommodations,
    updateInterview,
    updateSettings,
    pushToast,
  } = useApp();
  const navigate = useNavigate();

  const interview = interviews.find((i) => i.id === id) ?? interviews[0];

  const videoRef = useRef<HTMLVideoElement>(null);
  const screenPreviewRef = useRef<HTMLVideoElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const proceedingToLiveRef = useRef(false);
  const llmPreloadPromiseRef = useRef<Promise<void> | null>(null);
  const llmPreloadStartedRef = useRef(false);

  const [checking, setChecking] = useState(true);
  const [cameraOk, setCameraOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [screenOk, setScreenOk] = useState(false);
  const [fullscreenOk, setFullscreenOk] = useState(() => Boolean(document.fullscreenElement));
  const [deviceError, setDeviceError] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [speakerTested, setSpeakerTested] = useState(false);
  const [proctorConsent, setProctorConsent] = useState(false);
  const [recordConsent, setRecordConsent] = useState(settings.recordingConsent);
  const [startingLive, setStartingLive] = useState(false);

  const [accOpen, setAccOpen] = useState(false);
  const [accForm, setAccForm] = useState<AccommodationSettings>(
    interview?.accommodations ?? {
      extraTime25: false,
      alwaysOnCaptions: true,
      textOnlyResponses: false,
      screenReaderOptimized: false,
      notes: '',
    }
  );

  // Preload Gemini / ChatGPT questions while candidate completes camera & mic checks
  useEffect(() => {
    if (
      !interview ||
      llmPreloadStartedRef.current ||
      (interview.preloadedQuestions && interview.preloadedQuestions.length > 0)
    ) {
      return;
    }
    llmPreloadStartedRef.current = true;
    let active = true;
    const p = (async () => {
      const status = await getLlmStatus();
      if (!active || !status.configured) return;
      const res = await fetchLlmInterviewQuestions(interview, usedInterviewQuestions, 6000);
      if (!active || !res?.questions?.length) return;
      updateInterview(interview.id, {
        preloadedQuestions: res.questions,
      });
    })();
    llmPreloadPromiseRef.current = p;
    return () => {
      active = false;
    };
  }, [interview, updateInterview, usedInterviewQuestions]);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const runMandatoryDeviceCheck = useCallback(async () => {
    stopAudioMeter();
    setChecking(true);
    setCameraOk(false);
    setMicOk(false);
    setMicLevel(0);
    setDeviceError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setChecking(false);
      setDeviceError(
        'Browser media APIs are unavailable. Both a working camera and microphone are mandatory.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      mediaSession.setCamStream(stream);

      const hasLiveVideo = stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled);
      const hasLiveAudio = stream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled);

      setCameraOk(hasLiveVideo);
      setMicOk(hasLiveAudio);

      if (videoRef.current && hasLiveVideo) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      if (hasLiveAudio) {
        try {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const sampleMic = () => {
            analyser.getByteFrequencyData(data);
            const avg = data.reduce((sum, v) => sum + v, 0) / Math.max(1, data.length);
            setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
            rafRef.current = requestAnimationFrame(sampleMic);
          };
          rafRef.current = requestAnimationFrame(sampleMic);
        } catch {
          setMicLevel(15);
        }
      }

      if (!hasLiveVideo || !hasLiveAudio) {
        setDeviceError(
          `Mandatory check failed: ${!hasLiveVideo ? 'Camera not live. ' : ''}${
            !hasLiveAudio ? 'Microphone not live.' : ''
          }`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permission denied or hardware unavailable.';
      setCameraOk(false);
      setMicOk(false);
      setDeviceError(
        `Camera and Microphone access is mandatory (${msg}). Allow both devices and click Re-check.`
      );
    } finally {
      setChecking(false);
    }
  }, [stopAudioMeter]);

  useEffect(() => {
    void runMandatoryDeviceCheck();
    const onFs = () => setFullscreenOk(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);

    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      stopAudioMeter();
    };
  }, [runMandatoryDeviceCheck, stopAudioMeter]);

  const handleRequestScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      pushToast('Screen Share unsupported', 'Use Chrome, Edge, or Firefox desktop to share your screen.', 'error');
      return;
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      mediaSession.setScreenStream(screenStream);
      const track = screenStream.getVideoTracks()[0];
      if (track) {
        track.addEventListener('ended', () => {
          setScreenOk(false);
        });
      }
      if (screenPreviewRef.current) {
        screenPreviewRef.current.srcObject = screenStream;
        await screenPreviewRef.current.play().catch(() => {});
      }
      setScreenOk(true);
      pushToast('Screen Share verified', 'Your screen is shared for proctoring.', 'success');
    } catch {
      setScreenOk(false);
      pushToast('Screen Share required', 'Please select your screen or window to proceed.', 'warning');
    }
  };

  const handleEnterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setFullscreenOk(true);
      pushToast('Full-Screen enabled', 'Stay in full-screen mode during the interview.', 'success');
    } catch {
      pushToast('Full-Screen blocked', 'Click Allow or press F11 to enable full-screen mode.', 'warning');
    }
  };

  const testInterviewerVoice = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        `Hello! I am Aria, your AI interviewer for ${interview?.companyName ?? 'your mock interview'}. Audio is working clearly.`
      );
      utter.rate = settings.voiceRate;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.startsWith('en') && /natural|aria|google|samantha|jenny/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en'));
      if (preferred) utter.voice = preferred;
      window.speechSynthesis.speak(utter);
    }
    setSpeakerTested(true);
    pushToast('AI Voice Tested', 'Aria spoke a sample greeting through your speakers.', 'success');
  };

  if (!interview) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#080D1A] p-6 text-[#F8FAFC]">
        <GlassCard className="max-w-md p-6 text-center">
          <p className="text-sm text-[#94A3B8]">Mock interview session not found.</p>
          <Button className="mt-4" onClick={() => navigate('/candidate/practice')}>
            Choose Role &amp; Company
          </Button>
        </GlassCard>
      </div>
    );
  }

  const devicesPassed = !checking && cameraOk && micOk;
  const allChecksPassed = devicesPassed && screenOk && fullscreenOk;
  const canProceed = allChecksPassed && proctorConsent;

  const handleStartInterview = async () => {
    if (!canProceed || startingLive) return;
    setStartingLive(true);
    try {
      if (llmPreloadPromiseRef.current) {
        await Promise.race([
          llmPreloadPromiseRef.current,
          new Promise<void>((resolve) => window.setTimeout(resolve, 4500)),
        ]);
      }
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
      proceedingToLiveRef.current = true;
      stopAudioMeter();
      updateSettings({ recordingConsent: recordConsent });
      saveAccommodations(interview.id, accForm);
      updateInterview(interview.id, { deviceVerified: true });
      navigate(`/interview/${interview.id}/live`);
    } finally {
      setStartingLive(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#080D1A] text-[#F8FAFC]">
      <header className="border-b border-white/10 bg-[#10182B]/80 px-4 py-3.5 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Logo to="/candidate" />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              mediaSession.stopAll();
              if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
              navigate('/candidate/practice');
            }}
          >
            <ArrowLeft className="h-4 w-4" />
            Change Setup
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="cyan">Mandatory Proctoring Setup</Badge>
              <Badge variant="purple">{interview.companyName}</Badge>
              <Badge variant="neutral">{interview.experienceLevel}</Badge>
              {interview.assessmentMode === 'interview_plus_coding' && (
                <Badge variant="blue">
                  <Code2 className="h-3 w-3" />
                  Includes Coding
                </Badge>
              )}
            </div>
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-bold sm:text-3xl">
              {interview.jobTitle}
            </h1>
            <p className="text-sm text-[#94A3B8]">
              Complete all 4 checks: Camera, Microphone, Screen Share, and Full-Screen mode.
            </p>
          </div>

          <Button variant="secondary" onClick={() => setAccOpen(true)}>
            <Accessibility className="h-4 w-4 text-[#22D3EE]" />
            Accommodations
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Camera, Mic & Screen Share */}
          <GlassCard glow className="space-y-5 p-6 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">1. Camera, Microphone &amp; Screen Share</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={cameraOk ? 'success' : checking ? 'purple' : 'error'}>
                  {cameraOk ? 'Cam OK' : checking ? '...' : 'Cam X'}
                </Badge>
                <Badge variant={micOk ? 'success' : checking ? 'purple' : 'error'}>
                  {micOk ? 'Mic OK' : checking ? '...' : 'Mic X'}
                </Badge>
                <Badge variant={screenOk ? 'success' : 'warning'}>
                  {screenOk ? 'Screen OK' : 'Share Screen'}
                </Badge>
              </div>
            </div>

            <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#080D1A]">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  void e.currentTarget.play().catch(() => {});
                }}
                className={`h-full w-full scale-x-[-1] object-cover transition-opacity duration-200 ${
                  cameraOk ? 'opacity-100' : 'opacity-0'
                }`}
              />
              {!cameraOk && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EF4444]/15 text-[#FCA5A5]">
                    {checking ? <Camera className="h-8 w-8 text-[#C4B5FD]" /> : <XCircle className="h-8 w-8" />}
                  </div>
                  <p className="mt-3 text-sm font-semibold">
                    {checking ? 'Checking Camera & Microphone...' : 'Camera & Mic Required'}
                  </p>
                  {deviceError && (
                    <p className="mt-1 max-w-sm text-xs text-[#FCA5A5]">{deviceError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Live Mic Meter */}
            <div className="space-y-2 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
                  <Mic className={`h-3.5 w-3.5 ${micOk ? 'text-[#22C55E]' : 'text-[#EF4444]'}`} />
                  Live Microphone Input
                </span>
                <span className="font-mono text-[#22D3EE]">
                  {micOk ? `${micLevel}%` : 'Unavailable'}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#22D3EE] transition-all duration-75"
                  style={{ width: micOk ? `${Math.max(4, micLevel)}%` : '0%' }}
                />
              </div>
            </div>

            {/* Screen Share & Full-Screen Mandatory Actions */}
            <div className="grid gap-3 sm:grid-cols-2">
              <Button
                variant={screenOk ? 'secondary' : 'primary'}
                onClick={() => void handleRequestScreenShare()}
              >
                <Monitor className="h-4 w-4" />
                {screenOk ? 'Screen Shared ✓' : '1. Share Screen'}
              </Button>
              <Button
                variant={fullscreenOk ? 'secondary' : 'primary'}
                onClick={() => void handleEnterFullscreen()}
              >
                <Maximize2 className="h-4 w-4" />
                {fullscreenOk ? 'Full-Screen Active ✓' : '2. Enter Full-Screen'}
              </Button>
            </div>

            <video
              ref={screenPreviewRef}
              autoPlay
              muted
              playsInline
              className={`aspect-video w-full rounded-xl border border-white/10 bg-black object-contain ${
                screenOk ? 'block max-h-28' : 'hidden'
              }`}
            />

            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" className="flex-1" onClick={() => void runMandatoryDeviceCheck()}>
                <RefreshCw className="h-4 w-4" />
                Re-check Cam &amp; Mic
              </Button>
              <Button variant="secondary" className="flex-1" onClick={testInterviewerVoice}>
                <Volume2 className="h-4 w-4 text-[#22D3EE]" />
                {speakerTested ? 'Voice Verified' : 'Test AI Voice'}
              </Button>
            </div>
          </GlassCard>

          {/* Right: Proctoring Rules & Launch */}
          <GlassCard className="flex flex-col justify-between space-y-5 p-6 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#F59E0B]">
                <ShieldAlert className="h-5 w-5" />
                <h2 className="text-base font-semibold text-[#F8FAFC]">
                  2. Proctoring Rules (3 Chances System)
                </h2>
              </div>

              <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/8 p-4 text-xs leading-relaxed text-[#94A3B8]">
                <p className="font-semibold text-[#FCD34D]">
                  You will receive 3 Proctoring Warnings (Chances) — on the 4th violation, the interview ends automatically:
                </p>
                <ul className="mt-2 space-y-1.5">
                  <li>• Minimum <strong className="text-white">5 questions</strong> asked (continues with follow-ups if answered well).</li>
                  <li>• Using a mobile phone or looking down/away from screen triggers a proctoring strike.</li>
                  <li>• Another person entering the camera frame triggers a proctoring strike.</li>
                  <li>• Exiting full-screen, stopping screen share, or switching tabs triggers a proctoring strike.</li>
                </ul>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { label: 'Camera', ok: cameraOk },
                  { label: 'Microphone', ok: micOk },
                  { label: 'Screen Share', ok: screenOk },
                  { label: 'Full-Screen', ok: fullscreenOk },
                ].map((chk) => (
                  <div
                    key={chk.label}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                      chk.ok
                        ? 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#86EFAC]'
                        : 'border-white/10 bg-[#080D1A]/75 text-[#94A3B8]'
                    }`}
                  >
                    <span>{chk.label}</span>
                    <span>{chk.ok ? 'Ready ✓' : 'Required'}</span>
                  </div>
                ))}
              </div>

              {!devicesPassed && !checking && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3.5 text-xs text-[#FCA5A5]">
                  <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Both <strong>Camera</strong> and <strong>Microphone</strong> must work before you can proceed.
                  </span>
                </div>
              )}

              <div className="space-y-3">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={proctorConsent}
                    onChange={(e) => setProctorConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#8B5CF6]"
                  />
                  <span>
                    I understand I have <strong>3 proctoring chances</strong>; after 3 warnings, any
                    further violation will end the interview immediately.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={recordConsent}
                    onChange={(e) => setRecordConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
                  />
                  <span className="text-[#94A3B8]">
                    (Optional) Save local session metadata for personal review.
                  </span>
                </label>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full"
              disabled={!canProceed}
              onClick={handleStartInterview}
            >
              <Sparkles className="h-4 w-4" />
              {!devicesPassed
                ? 'Blocked: Working Camera & Mic Required'
                : !screenOk
                ? 'Click "1. Share Screen" to Continue'
                : !fullscreenOk
                ? 'Click "2. Enter Full-Screen" to Continue'
                : !proctorConsent
                ? 'Accept Proctoring Rules to Start'
                : 'Start Proctored Mock Interview'}
            </Button>
          </GlassCard>
        </div>
      </main>

      <ModalDialog
        open={accOpen}
        onClose={() => setAccOpen(false)}
        title="Interview Accommodations"
        subtitle="Adjust accessibility preferences before starting."
      >
        <div className="space-y-4">
          {[
            { key: 'extraTime25' as const, title: '+25% Extended Time', desc: 'Adds 25% more time to your timers.' },
            { key: 'alwaysOnCaptions' as const, title: 'Always-On Captions', desc: 'Keeps live captions visible.' },
            { key: 'textOnlyResponses' as const, title: 'Text-Only Mode', desc: 'Type answers while mic stays verified.' },
            { key: 'screenReaderOptimized' as const, title: 'Screen-Reader Announcements', desc: 'ARIA live question alerts.' },
          ].map((opt) => (
            <label
              key={opt.key}
              className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/10 bg-[#080D1A]/75 p-3.5"
            >
              <div>
                <p className="text-sm font-semibold text-[#F8FAFC]">{opt.title}</p>
                <p className="text-xs text-[#94A3B8]">{opt.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={accForm[opt.key]}
                onChange={(e) => setAccForm((p) => ({ ...p, [opt.key]: e.target.checked }))}
                className="mt-1 h-4 w-4 accent-[#8B5CF6]"
              />
            </label>
          ))}
          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setAccOpen(false)}>Cancel</Button>
            <Button onClick={() => { saveAccommodations(interview.id, accForm); setAccOpen(false); }}>
              Save
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
