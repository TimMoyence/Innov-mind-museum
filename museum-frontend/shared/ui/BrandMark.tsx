import { Image, StyleSheet, useWindowDimensions, type ImageSourcePropType } from 'react-native';

const musaiumLogo = require('../../assets/images/logo.png') as ImageSourcePropType;

export const BrandMark = () => {
  const { width } = useWindowDimensions();
  const size = Math.min(Math.max(Math.round(width * 0.18), 64), 80);

  return (
    <Image
      source={musaiumLogo}
      resizeMode="contain"
      accessibilityLabel="Musaium logo"
      style={[styles.logo, { width: size, height: size }]}
    />
  );
};

const styles = StyleSheet.create({ logo: { alignSelf: 'center' } });
