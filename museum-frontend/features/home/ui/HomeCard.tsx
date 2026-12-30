import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { useProactiveMuseumSuggestion } from '@/features/chat/application/useProactiveMuseumSuggestion';
import { useResumableSession } from '@/features/chat/application/useResumableSession';
import type { useStartConversation } from '@/features/chat/application/useStartConversation';
import { ConversationResumptionBanner } from '@/features/chat/ui/ConversationResumptionBanner';
import { ProactiveMuseumBanner } from '@/features/chat/ui/ProactiveMuseumBanner';
import { useDailyArt } from '@/features/daily-art/application/useDailyArt';
import { DailyArtCard } from '@/features/daily-art/ui/DailyArtCard';
import type { useLocation } from '@/features/museum/application/useLocation';

interface HomeCardProps {
  readonly location: ReturnType<typeof useLocation>;
  readonly startConversation: ReturnType<typeof useStartConversation>['startConversation'];
}

const ArtworkOfTheDay = () => {
  const { artwork, dismiss } = useDailyArt();
  return artwork ? <DailyArtCard artwork={artwork} onDismiss={() => void dismiss()} /> : null;
};

const NearbyMuseum = ({ location, startConversation }: HomeCardProps) => {
  const { museum, isLoading, dismiss } = useProactiveMuseumSuggestion(location);
  if (isLoading) return null;
  if (!museum) return <ArtworkOfTheDay />;
  return (
    <ProactiveMuseumBanner
      museum={museum}
      onStart={({ id, name, coordinates }) =>
        void startConversation({ tool: 'audio', museumId: id, museumName: name, coordinates })
      }
      onDismiss={() => void dismiss()}
      onChooseAnother={() => {
        router.push('/(stack)/museums-picker');
      }}
    />
  );
};

export const HomeCard = ({
  isHidden,
  ...props
}: HomeCardProps & { readonly isHidden: boolean }) => {
  const { session, isLoading, dismiss } = useResumableSession();
  if (session === undefined) return null;
  return (
    <View style={isHidden || (isLoading && !session) ? styles.hidden : null}>
      {session ? (
        <ConversationResumptionBanner
          session={session}
          onResume={(id) => {
            router.push(`/(stack)/chat/${id}`);
          }}
          onDismiss={() => void dismiss()}
        />
      ) : (
        <NearbyMuseum {...props} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({ hidden: { display: 'none' } });
