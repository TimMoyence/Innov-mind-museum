import type { VoiceClip } from './chatSessionLogic.pure';

export interface SendAttempt extends VoiceClip {
  id?: string;
  text?: string;
  imageUri?: string;
}

export interface StrategyContext {
  isLowData: boolean;
  isOffline: boolean;
  isConnected: boolean;
  museumName: string | null;
  isFirstTurn: boolean;
}

export type StrategyKind = 'cache' | 'offline' | 'audio' | 'streaming';

export const hasContent = (attempt: SendAttempt): boolean => {
  if (attempt.text?.trim()) return true;
  if (attempt.imageUri) return true;
  if (attempt.audioUri) return true;
  if (attempt.audioBlob) return true;
  return false;
};

const isAnswerableFromCache = (
  { text, imageUri }: SendAttempt,
  { isLowData, museumName, isFirstTurn }: StrategyContext,
): boolean => isLowData && isFirstTurn && Boolean(museumName) && Boolean(text?.trim()) && !imageUri;

export const pickSendStrategy = (
  attempt: SendAttempt,
  context: StrategyContext,
): StrategyKind | null => {
  if (!hasContent(attempt)) return null;

  if (attempt.audioUri || attempt.audioBlob) return 'audio';
  if (isAnswerableFromCache(attempt, context)) return 'cache';
  return context.isOffline ? 'offline' : 'streaming';
};
