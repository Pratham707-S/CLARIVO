export interface SpeechToTextProvider {
  transcribe(input: {
    audio: Buffer;
    mimeType: string;
    signal: AbortSignal;
    language: "auto" | "english" | "hindi" | "hinglish" | "marathi";
  }): Promise<{ text: string; language?: string; durationSeconds?: number }>;
}

export class SpeechProviderError extends Error {
  constructor(public readonly code: "NOT_CONFIGURED" | "RATE_LIMITED" | "UNAVAILABLE" | "REJECTED") {
    super(code);
  }
}
