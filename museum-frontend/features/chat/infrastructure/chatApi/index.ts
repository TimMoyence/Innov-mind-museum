import { postAudioMessage, synthesizeSpeech } from './audio';
import { getMessageImageUrl } from './image';
import {
  archiveSession,
  deleteSessionIfEmpty,
  getSession,
  listSessions,
  reportMessage,
  setMessageFeedback,
  setSessionContext,
} from './metadata';
import { createSession, postMessage } from './send';

export const chatApi = {
  createSession,
  postMessage,
  postAudioMessage,
  synthesizeSpeech,
  getMessageImageUrl,
  getSession,
  archiveSession,
  deleteSessionIfEmpty,
  listSessions,
  reportMessage,
  setMessageFeedback,
  setSessionContext,
} as const;

export {
  postAudioMessage,
  synthesizeSpeech,
  getMessageImageUrl,
  archiveSession,
  deleteSessionIfEmpty,
  getSession,
  listSessions,
  reportMessage,
  setMessageFeedback,
  setSessionContext,
  createSession,
  postMessage,
};
export type { SetSessionContextResult } from './metadata';
