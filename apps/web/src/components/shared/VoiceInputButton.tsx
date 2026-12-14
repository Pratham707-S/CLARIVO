"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, RotateCcw, Square, X } from "lucide-react";
import { clarivoApi } from "@/lib/api/endpoints";

export interface VoiceInputButtonProps {
  onTranscribed: (text: string) => void;
  disabled?: boolean;
  maxDurationSeconds?: number;
  className?: string;
}

type VoiceLanguage = "auto" | "english" | "hindi" | "hinglish" | "marathi";

export function VoiceInputButton({
  onTranscribed,
  disabled = false,
  maxDurationSeconds = 180,
  className = "",
}: VoiceInputButtonProps) {
  const [status, setStatus] = useState<"idle" | "recording" | "transcribing" | "error">("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);
  const [language, setLanguage] = useState<VoiceLanguage>("hinglish");
  const [lastLanguage, setLastLanguage] = useState<VoiceLanguage>("hinglish");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const durationRef = useRef(0);
  const cancelledRef = useRef(false);
  const inFlightRef = useRef(false);

  const cleanupMedia = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanupMedia();
    };
  }, []);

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
        <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
          <span className="tabular-nums">{formattedTime}</span>
          <button
            type="button"
            onClick={stopRecording}
            aria-label="Stop recording"
            title="Stop and transcribe"
            className="cursor-pointer rounded-full bg-rose-600 p-1 text-white hover:bg-rose-700"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Cancel recording"
            title="Cancel recording"
            className="cursor-pointer rounded-full p-0.5 text-rose-600 hover:bg-rose-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : null}

      {status === "transcribing" ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span aria-hidden="true" className="inline-flex h-3 items-center gap-0.5">
            <span className="h-1.5 w-0.5 animate-pulse rounded-full bg-indigo-500" />
            <span className="h-3 w-0.5 animate-pulse rounded-full bg-indigo-500 [animation-delay:120ms]" />
            <span className="h-2 w-0.5 animate-pulse rounded-full bg-indigo-500 [animation-delay:240ms]" />
          </span>
          <span>Converting to text…</span>
        </span>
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
