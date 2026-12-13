export interface SpeechToTextProvider {
  transcribe(input: {
    audio: Buffer;
    mimeType: string;
    signal: AbortSignal;
  }): Promise<{ text: string; language?: string; durationSeconds?: number }>;
}

export class SpeechProviderError extends Error {
  constructor(public readonly code: "NOT_CONFIGURED" | "RATE_LIMITED" | "UNAVAILABLE" | "REJECTED") {
    super(code);
  }
}
