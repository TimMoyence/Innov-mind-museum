import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, View } from 'react-native';

import { MuseumPickerScreen, type SelectedMuseum } from '@/features/museum/ui/MuseumPickerScreen';
import { useStartConversation } from '@/features/chat/application/useStartConversation';
import { goBack } from '@/shared/lib/goBack';
import { ErrorState } from '@/shared/ui/ErrorState';
import { useTheme } from '@/shared/ui/ThemeContext';

export default function MuseumPickerRoute() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { error, startConversation } = useStartConversation();

  const handleSelect = (museum: SelectedMuseum): void => {
    void startConversation({
      replace: true,
      museumMode: true,
      museumName: museum.name,
      ...(museum.kind === 'local'
        ? { museumId: museum.museumId }
        : { coordinates: { lat: museum.latitude, lng: museum.longitude } }),
    });
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.cardBackground,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {error ? <ErrorState title={error} /> : null}
      <MuseumPickerScreen onSelect={handleSelect} onClose={goBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
