import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import {
  onAccountChange,
  watchSession,
} from '@/features/settings/infrastructure/accountPreference';
import i18n from '@/shared/i18n/i18n';
import type { QueuedMessage } from './offlineQueue';
import { OfflineQueue } from './offlineQueue';
import { useConnectivity } from '@/shared/infrastructure/connectivity/useConnectivity';
import { storage } from '@/shared/infrastructure/storage';
import {
  persistOfflineImage,
  cleanupOfflineImage,
  cleanupOfflineImages,
  purgeViewedPhotos,
} from './offlineImageStorage';

function handleEvictedMessages(messages: QueuedMessage[]): void {
  const uris = messages
    .map((m) => m.imageUri)
    .filter((uri): uri is string => typeof uri === 'string');
  void cleanupOfflineImages(uris);
}

const OfflineQueueContext = createContext<OfflineQueue | null>(null);

export const OfflineQueueProvider = ({ children }: { children: ReactNode }) => {
  const [queue] = useState(() => new OfflineQueue({ storage, onEvict: handleEvictedMessages }));

  useEffect(() => {
    void queue.hydrate();
    void purgeViewedPhotos();
    return onAccountChange((isSameVisitor) => {
      if (!isSameVisitor) queue.clear();
    });
  }, [queue]);

  return createElement(OfflineQueueContext.Provider, { value: queue }, children);
};

export const useOfflineQueue = () => {
  const queue = useContext(OfflineQueueContext);
  if (!queue) {
    throw new Error('useOfflineQueue must be used inside OfflineQueueProvider');
  }
  const { isOnline } = useConnectivity();

  const snapshot = useSyncExternalStore(
    useCallback((cb: () => void) => queue.subscribe(cb), [queue]),
    () => queue.getAll(),
  );

  const enqueue = useCallback(
    async (msg: Omit<QueuedMessage, 'id' | 'createdAt' | 'retryCount'>) => {
      const isSameSession = watchSession();
      let imageUri = msg.imageUri;
      if (imageUri) {
        try {
          imageUri = await persistOfflineImage(imageUri);
        } catch {
          console.warn('[OfflineQueue] Image persistence failed, enqueueing without image');
          imageUri = undefined;
          Alert.alert(i18n.t('common.error'), i18n.t('chat.offlineImageFailed'));
        }
      }
      if (!isSameSession()) {
        if (imageUri) void cleanupOfflineImage(imageUri);
        return null;
      }
      return queue.enqueue({ ...msg, imageUri });
    },
    [queue],
  );

  const dequeue = useCallback(
    ({ keepsPhoto = false } = {}) => {
      const item = queue.dequeue();
      if (item?.imageUri && !keepsPhoto) {
        void cleanupOfflineImage(item.imageUri);
      }
      return item;
    },
    [queue],
  );

  return {
    pendingMessages: snapshot,
    pendingCount: snapshot.length,
    isOffline: !isOnline,
    enqueue,
    dequeue,
    peek: useCallback(() => queue.peek(), [queue]),
    isQueued: useCallback((id: string) => queue.getAll().some((m) => m.id === id), [queue]),
    remove: useCallback(
      (id: string) => {
        const all = queue.getAll();
        const target = all.find((m) => m.id === id);
        if (target?.imageUri) {
          void cleanupOfflineImage(target.imageUri);
        }
        queue.remove(id);
      },
      [queue],
    ),
  };
};
