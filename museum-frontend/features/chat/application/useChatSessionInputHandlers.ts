import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { router } from 'expo-router';

import { chatApi } from '@/features/chat/infrastructure/chatApi';
import type { useChatSession } from './useChatSession';

interface ChatSessionInputHandlersParams {
  sessionId: string;
  isEmpty: boolean;
  navigationCanGoBack: () => boolean;
  selectedImage: string | null;
  setSelectedImage: (uri: string | null) => void;
  sendMessage: ReturnType<typeof useChatSession>['sendMessage'];
}

interface ChatSessionInputHandlers {
  text: string;
  setText: (value: string) => void;
  isClosing: boolean;
  onSend: () => Promise<void>;
  sendOrKeep: (text: string, imageUri?: string | null) => Promise<void>;
  sendFollowUp: (followUp: string) => void;
  onClose: () => Promise<void>;
}

export const useChatSessionInputHandlers = (
  params: ChatSessionInputHandlersParams,
): ChatSessionInputHandlers => {
  const [text, setText] = useState('');
  const [isClosing, setIsClosing] = useState(false);

  const { selectedImage, setSelectedImage, sendMessage } = params;
  const draftRef = useRef('');
  useEffect(() => {
    draftRef.current = text.trim() || (selectedImage ?? '');
  }, [text, selectedImage]);

  const sendOrKeep = useCallback(
    async (nextText: string, imageUri: string | null = null) => {
      const sent = await sendMessage({
        text: nextText || undefined,
        imageUri: imageUri ?? undefined,
      });
      if (sent || draftRef.current) return;
      setText(nextText);
      setSelectedImage(imageUri);
    },
    [sendMessage, setSelectedImage],
  );

  const onSend = useCallback(async () => {
    Keyboard.dismiss();
    const currentText = text.trim();
    if (!currentText && !selectedImage) return;

    setText('');
    setSelectedImage(null);
    draftRef.current = '';
    await sendOrKeep(currentText, selectedImage);
  }, [text, selectedImage, setSelectedImage, sendOrKeep]);

  const isFollowUpLeavingRef = useRef(false);
  const sendFollowUp = useCallback(
    (followUp: string) => {
      if (isFollowUpLeavingRef.current) return;
      isFollowUpLeavingRef.current = true;
      void params.sendMessage({ text: followUp }).finally(() => {
        isFollowUpLeavingRef.current = false;
      });
    },
    [params],
  );

  const onClose = useCallback(async () => {
    if (isClosing) return;
    setIsClosing(true);
    try {
      if (params.isEmpty) await chatApi.deleteSessionIfEmpty(params.sessionId);
    } catch {
    } finally {
      setIsClosing(false);
    }
    if (params.navigationCanGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/conversations');
  }, [isClosing, params]);

  return {
    text,
    setText,
    isClosing,
    onSend,
    sendOrKeep,
    sendFollowUp,
    onClose,
  };
};
