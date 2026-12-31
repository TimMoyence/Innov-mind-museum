import { Linking, Platform } from 'react-native';

export const openInNativeMaps = ({ lat, lng }: { lat: number; lng: number }): void => {
  const directions =
    Platform.OS === 'ios'
      ? 'https://maps.apple.com/?daddr='
      : 'https://www.google.com/maps/dir/?api=1&destination=';
  void Linking.openURL(`${directions}${String(lat)},${String(lng)}`);
};
