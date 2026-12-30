import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { AuthMeResponse } from '@/features/auth/application/useMe';
import { authService } from '@/features/auth/infrastructure/authApi';
import type { TtsVoice } from '@/features/settings/voice-catalog';

export const useUpdateTtsVoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (voice: TtsVoice | null) => authService.updateTtsVoice(voice),
    scope: { id: 'tts-voice' },
    networkMode: 'always',
    onSuccess: (_answer, ttsVoice) => {
      queryClient.setQueryData<AuthMeResponse>(
        ['user', 'me'],
        (profile) => profile && { ...profile, user: { ...profile.user, ttsVoice } },
      );
      void queryClient.invalidateQueries({ queryKey: ['user', 'me'] });
    },
  });
};
