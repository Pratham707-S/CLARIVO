"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, RotateCcw, Square, X } from "lucide-react";
import { resolveRequestUrl } from "@/lib/api/client";

function readRoleCsrfToken(): { portal?: "developer" | "client" | undefined; csrf?: string | undefined } {
  if (typeof document === "undefined" || typeof window === "undefined") return {};
  const cookies = document.cookie ? document.cookie.split(";") : [];
  const read = (name: string): string | undefined => {
    for (const raw of cookies) {
      const [k, ...rest] = raw.trim().split("=");
      if (k === name) return decodeURIComponent(rest.join("="));
    }
    return undefined;
  };
  const pathname = window.location.pathname;
  if (pathname.startsWith("/dashboard")) {
    return {
      portal: "developer",
      csrf: read("clarivo_developer_csrf") ?? read("clarivo_demo_dev_csrf") ?? read("clarivo_csrf"),
    };
  }
  if (
    pathname.startsWith("/client") ||
    pathname.startsWith("/connect-developer") ||
    pathname.startsWith("/accept-invite")
  ) {
    return {
      portal: "client",
      csrf: read("clarivo_client_csrf") ?? read("clarivo_demo_client_csrf") ?? read("clarivo_csrf"),
    };
  }
  return { csrf: read("clarivo_csrf") };
}

export interface VoiceInputButtonProps {
  onTranscribed: (text: string) => void;
  disabled?: boolean;
  maxDurationSeconds?: number;
  className?: string;
}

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

  const transcribeBlob = async (blob: Blob, recordedSeconds: number) => {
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
      const mimeType = (blob.type || "audio/webm").split(";")[0]?.trim().toLowerCase() || "audio/webm";
      const { portal, csrf } = readRoleCsrfToken();
      const headers: Record<string, string> = {
        "Content-Type": mimeType,
        "X-Audio-Duration-Ms": String(Math.max(1000, recordedSeconds * 1000)),
      };
      if (portal) headers["X-Clarivo-Portal"] = portal;
      if (csrf) headers["X-CSRF-Token"] = csrf;

      const res = await fetch(resolveRequestUrl("/api/v1/speech/transcriptions"), {
        method: "POST",
        credentials: "include",
        headers,
        body: blob,
        signal: controller.signal,
      });

      if (res.status === 404 || res.status === 501 || res.status === 503) {
        throw new Error("Voice transcription service is currently unavailable. Please type your message.");
      }
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        const msg =
          payload && typeof payload === "object" && "error" in payload && payload.error && typeof payload.error.message === "string"
            ? payload.error.message
            : "Transcription failed. Please retry or type your message.";
        throw new Error(msg);
      }

      const data = (await res.json()) as { transcript?: string; text?: string };
      const text = (data.transcript ?? data.text ?? "").trim();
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
        void transcribeBlob(blob, durationRef.current || 1);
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
        <button
          type="button"
          disabled={disabled}
          onClick={() => void startRecording()}
          aria-label="Start voice input"
          title="Voice input (English, Hindi, Hinglish · processed via Groq Whisper)"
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
          <span>Transcribing…</span>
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
              onClick={() => void transcribeBlob(lastBlob, durationRef.current || 1)}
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
