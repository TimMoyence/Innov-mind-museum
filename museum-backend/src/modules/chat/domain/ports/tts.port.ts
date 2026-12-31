export interface TtsResult {
  audio: Buffer;
  contentType: string;
}

export interface TextToSpeechService {
  synthesize(input: { text: string; voice?: string; requestId?: string }): Promise<TtsResult>;
}
