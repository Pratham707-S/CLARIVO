"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, RotateCcw, Square, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export interface VoiceInputButtonProps {
  onTranscribed: (text: string) => void;
  disabled?: boolean;
  maxDurationSeconds?: number;
  className?: string;
}

type VoiceLanguage = "auto" | "english" | "hindi" | "hinglish" | "marathi";

const VOICE_LANGUAGE_LABELS: Record<VoiceLanguage, string> = {
  auto: "Auto",
  english: "English",
  hindi: "Hindi",
  hinglish: "Hinglish",
  marathi: "Marathi",
};

const WAVEFORM_BAR_COUNT = 16;
const IDLE_BARS = Array.from({ length: WAVEFORM_BAR_COUNT }, () => 0.18);

export function VoiceInputButton({
  onTranscribed,
  disabled = false,
  maxDurationSeconds = 180,
  className = "",
}: VoiceInputButtonProps) {
  const reducedMotion = useReducedMotion();
  const [status, setStatus] = useState<"idle" | "recording" | "transcribing" | "error">("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);
  const [language, setLanguage] = useState<VoiceLanguage>("hinglish");
  const [lastLanguage, setLastLanguage] = useState<VoiceLanguage>("hinglish");
  const [bars, setBars] = useState<number[]>(IDLE_BARS);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const durationRef = useRef(0);
  const cancelledRef = useRef(false);
  const inFlightRef = useRef(false);

  const cleanupAudioAnalyser = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors on already-closed nodes.
      }
      sourceNodeRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx.state !== "closed") {
        void ctx.close().catch(() => undefined);
      }
    }
    setBars(IDLE_BARS);
  }, []);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    cleanupAudioAnalyser();
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
  }, [cleanupAudioAnalyser]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const transcribeBlob = async (blob: Blob, recordedSeconds: number, selectedLanguage: VoiceLanguage) => {
    if (inFlightRef.current) return;
    if (blob.size < 256) {
      setStatus("error");
      setErrorMessage("Recording was empty. Please speak clearly and try again.");
      return;
    }
    inFlightRef.current = true;
    setStatus("transcribing");
    setErrorMessage(null);

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 45_000);
    try {
      const data = await clarivoApi.speech.transcribe(
        blob,
        controller.signal,
        Math.max(1000, recordedSeconds * 1000),
        selectedLanguage,
      );
      const text = data.transcript.trim();
      if (!text) {
        throw new Error("No speech was detected in the recording.");
      }
      setLastBlob(null);
      setStatus("idle");
      onTranscribed(text);
    } catch (err) {
      setStatus("error");
      setErrorMessage(
        err instanceof DOMException && err.name === "AbortError"
          ? "Voice transcription timed out. Please retry."
          : err instanceof Error
            ? err.message
            : "Unable to transcribe audio. Please retry.",
      );
    } finally {
      window.clearTimeout(timeout);
      inFlightRef.current = false;
    }
  };

  const startRecording = async () => {
    if (disabled || status === "recording" || status === "transcribing") return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setStatus("error");
      setErrorMessage("Audio recording is not supported in this browser.");
      return;
    }

    setErrorMessage(null);
    setLastBlob(null);
    cancelledRef.current = false;
    chunksRef.current = [];
    setElapsedSeconds(0);
    durationRef.current = 0;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          chunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        cleanupMedia();
        if (cancelledRef.current) {
          setStatus("idle");
          return;
        }
        setLastBlob(blob);
        setLastLanguage(language);
        void transcribeBlob(blob, durationRef.current || 1, language);
      };

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);

          audioCtxRef.current = audioCtx;
          sourceNodeRef.current = source;
          analyserRef.current = analyser;

          const bins = new Uint8Array(analyser.frequencyBinCount);
          let lastSampleAt = 0;

          const sampleWaveform = (now: number) => {
            if (!analyserRef.current) return;
            const minIntervalMs = reducedMotion ? 220 : 32;
            if (now - lastSampleAt >= minIntervalMs) {
              lastSampleAt = now;
              analyserRef.current.getByteFrequencyData(bins);
              setBars((prev) =>
                prev.map((prevVal, index) => {
                  const binIndex = Math.min(bins.length - 1, index + 1);
                  const raw = (bins[binIndex] ?? 0) / 255;
                  const shaped = Math.min(1, Math.max(0.16, Math.pow(raw, 0.85) * 0.95 + 0.16));
                  return reducedMotion ? shaped : prevVal * 0.48 + shaped * 0.52;
                }),
              );
            }
            rafRef.current = window.requestAnimationFrame(sampleWaveform);
          };

          rafRef.current = window.requestAnimationFrame(sampleWaveform);
        }
      } catch {
        // Proceed without visual waveform if Web Audio API is unavailable.
      }

      recorder.start(250);
      setStatus("recording");
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          durationRef.current = next;
          if (next >= maxDurationSeconds) {
            recorder.stop();
            return maxDurationSeconds;
          }
          return next;
        });
      }, 1000);
    } catch {
      cleanupMedia();
      setStatus("error");
      setErrorMessage("Microphone permission was denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      cleanupMedia();
    }
    setStatus("idle");
    setErrorMessage(null);
  };

  const formattedTime = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, "0")}:${String(elapsedSeconds % 60).padStart(2, "0")}`;

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {status === "idle" ? (
        <select
          aria-label="Voice transcription language"
          value={language}
          onChange={(event) => setLanguage(event.target.value as VoiceLanguage)}
          disabled={disabled}
          className="h-8 max-w-28 rounded-full border border-slate-200/90 bg-white/85 px-2 text-[11px] text-[#526080] outline-none focus:border-[#4F46E5]"
        >
          <option value="english">English</option>
          <option value="hindi">Hindi</option>
          <option value="hinglish">Hinglish</option>
          <option value="marathi">Marathi</option>
          <option value="auto">Auto</option>
        </select>
      ) : null}
      {status === "idle" ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => void startRecording()}
          aria-label="Start voice input"
          title={`Voice input (${language}) · processed via Groq Whisper`}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200/90 bg-white/85 text-[#526080] shadow-2xs transition hover:border-[#4F46E5]/40 hover:text-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Mic className="h-3.5 w-3.5" />
        </button>
      ) : null}

      {status === "recording" ? (
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-[#4F46E5]/25 bg-[linear-gradient(135deg,rgba(239,246,255,0.96)_0%,rgba(245,243,255,0.96)_100%)] px-3 py-1.5 text-[11px] font-medium text-[#1E1B4B] shadow-[0_10px_28px_-14px_rgba(79,70,229,0.45)] backdrop-blur-md ${
            reducedMotion ? "" : "animate-[clarivo-voice-panel-in_200ms_cubic-bezier(0.16,1,0.3,1)] transition-all duration-200 ease-out"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#3730A3]">
            <span
              className={`h-2 w-2 rounded-full bg-gradient-to-tr from-[#2563EB] to-[#7C3AED] ${
                reducedMotion ? "" : "animate-pulse"
              }`}
            />
            <span>Listening to you...</span>
          </span>

          <div className="flex h-5 items-center gap-[2.5px] px-0.5" aria-hidden="true">
            {bars.map((level, idx) => (
              <span
                key={idx}
                style={{
                  transform: `scaleY(${level.toFixed(3)})`,
                }}
                className={`h-4 w-[2.5px] origin-center rounded-full bg-gradient-to-t from-[#2563EB] via-[#4F46E5] to-[#7C3AED] ${
                  reducedMotion ? "" : "transition-transform duration-75 ease-out"
                }`}
              />
            ))}
          </div>

          <span className="tabular-nums text-[11px] font-semibold text-[#312E81]">
            {formattedTime}
          </span>

          <span className="rounded-full border border-[#4F46E5]/20 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#4338CA]">
            {VOICE_LANGUAGE_LABELS[language]}
          </span>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={cancelRecording}
              aria-label="Cancel recording"
              title="Cancel recording"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-slate-200/90 bg-white/85 text-[#475569] transition hover:border-slate-300 hover:bg-white hover:text-[#0F172A]"
            >
              <X className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={stopRecording}
              aria-label="Stop recording"
              title="Stop and convert to text"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#7C3AED_100%)] text-white shadow-xs transition hover:brightness-110"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
            </button>
          </div>
        </div>
      ) : null}

      {status === "transcribing" ? (
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex max-w-full items-center gap-2 rounded-2xl border border-[#4F46E5]/25 bg-[linear-gradient(135deg,rgba(239,246,255,0.96)_0%,rgba(243,232,255,0.94)_100%)] px-3 py-1.5 text-[11px] font-semibold text-[#3730A3] shadow-[0_10px_28px_-14px_rgba(79,70,229,0.38)] backdrop-blur-md ${
            reducedMotion ? "" : "animate-[clarivo-voice-panel-in_180ms_cubic-bezier(0.16,1,0.3,1)] transition-all duration-200 ease-out"
          }`}
        >
          <Loader2 className={`h-3.5 w-3.5 text-[#4F46E5] ${reducedMotion ? "" : "animate-spin"}`} />
          <span>Converting to text...</span>
          <span className="rounded-full border border-[#4F46E5]/20 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#4338CA]">
            {VOICE_LANGUAGE_LABELS[lastLanguage]}
          </span>
        </div>
      ) : null}

      {status === "error" ? (
        <div
          role="alert"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900"
        >
          <span>{errorMessage}</span>
          {lastBlob ? (
            <button
              type="button"
              onClick={() => void transcribeBlob(lastBlob, durationRef.current || 1, lastLanguage)}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold underline"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="cursor-pointer font-semibold underline"
            >
              Try again
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setStatus("idle");
              setErrorMessage(null);
            }}
            aria-label="Dismiss voice error"
            className="cursor-pointer text-amber-700"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
