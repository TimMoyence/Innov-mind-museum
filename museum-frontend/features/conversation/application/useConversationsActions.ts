import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { chatApi } from '@/features/chat';
import { useChatSessionStore } from '@/features/chat/infrastructure/chatSessionStore';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { dropRefusedQuestionsOf } from '@/features/chat/application/refusedQuestions';
import { isNotFound } from '@/shared/lib/errors';

const isGone = async (id: string): Promise<boolean> => {
  try {
    return (await chatApi.archiveSession(id)).deleted;
  } catch (error) {
    return isNotFound(error);
  }
};

export function useConversationsActions() {
  const { t } = useTranslation();

  const removeItems = useConversationsStore((s) => s.removeItems);
  const savedSessionIds = useConversationsStore((s) => s.savedSessionIds);
  const toggleSaved = useConversationsStore((s) => s.toggleSaved);
  const sortMode = useConversationsStore((s) => s.sortMode);
  const setSortMode = useConversationsStore((s) => s.setSortMode);

  const [isSavedOnly, setIsSavedOnly] = useState(false);
  const [menuStatus, setMenuStatus] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const toggleSortMode = () => {
    Alert.alert(t('conversations.sort_title'), undefined, [
      {
        text: t('conversations.sort_option_recent'),
        onPress: () => {
          setSortMode('recent');
          setMenuStatus(t('conversations.sorted_by_recency'));
        },
      },
      {
        text: t('conversations.sort_option_messages'),
        onPress: () => {
          setSortMode('messages');
          setMenuStatus(t('conversations.sorted_by_messages'));
        },
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const toggleSavedFilter = () => {
    setIsSavedOnly((previous) => {
      const next = !previous;
      setMenuStatus(next ? t('conversations.showing_saved_only') : t('conversations.showing_all'));
      return next;
    });
  };

  const toggleSavedSession = useCallback(
    (sessionId: string) => {
      const isNowSaved = toggleSaved(sessionId);
      setMenuStatus(
        isNowSaved ? t('conversations.session_saved') : t('conversations.session_unsaved'),
      );
    },
    [toggleSaved, t],
  );

  const deleteSessions = useCallback(
    async (ids: string[]) => {
      setIsDeleting(true);
      const answers = await Promise.all(ids.map(isGone));
      const removed = ids.filter((_, index) => answers[index]);
      removeItems(removed);
      removed.forEach(useChatSessionStore.getState().clearSession);
      removed.forEach(dropRefusedQuestionsOf);
      setMenuStatus(removed.length < ids.length ? t('conversations.delete_failed') : '');
      setIsDeleting(false);
    },
    [removeItems, t],
  );

  const confirmDelete = useCallback(
    (ids: string[], onConfirmed?: () => void) => {
      Alert.alert(
        t('conversations.delete_confirm'),
        t('conversations.selected_count', { count: ids.length }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('common.delete'),
            style: 'destructive',
            onPress: () => {
              onConfirmed?.();
              void deleteSessions(ids);
            },
          },
        ],
      );
    },
    [t, deleteSessions],
  );

  return {
    isSavedOnly,
    menuStatus,
    isDeleting,
    sortMode,
    savedSessionIds,
    toggleSortMode,
    toggleSavedFilter,
    toggleSavedSession,
    confirmDelete,
  };
}
