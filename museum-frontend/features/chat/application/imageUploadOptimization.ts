import { Image } from 'expo-image';
import * as ImageManipulator from 'expo-image-manipulator';

import type {
  CompressionDecision,
  ImageProfile,
} from '@/features/chat/application/compressionDecision.pure';

interface ImageDimensions {
  width: number;
  height: number;
}

const getImageDimensions = async (uri: string): Promise<ImageDimensions | null> => {
  try {
    const ref = await Image.loadAsync({ uri });
    return { width: ref.width, height: ref.height };
  } catch {
    return null;
  }
};

const SaveFormatByProfile: Record<ImageProfile['format'], ImageManipulator.SaveFormat> = {
  webp: ImageManipulator.SaveFormat.WEBP,
  jpeg: ImageManipulator.SaveFormat.JPEG,
};

const buildProfileResizeAction = (
  profile: ImageProfile,
  dimensions: ImageDimensions | null,
): { resize: { width?: number; height?: number } } => {
  if (dimensions && dimensions.height > dimensions.width) {
    return { resize: { height: profile.maxDimensionPx } };
  }
  return { resize: { width: profile.maxDimensionPx } };
};

const encode = async (
  uri: string,
  profile: ImageProfile,
  dimensions: ImageDimensions | null,
): Promise<string> => {
  const { resize } = buildProfileResizeAction(profile, dimensions);
  const image = await ImageManipulator.ImageManipulator.manipulate(uri)
    .resize(resize)
    .renderAsync();
  const saved = await image.saveAsync({
    compress: profile.quality,
    format: SaveFormatByProfile[profile.format],
  });
  return saved.uri;
};

export const optimizeImageAdaptive = async (
  uri: string,
  { upload }: CompressionDecision,
): Promise<{ uploadUri: string }> => {
  const dimensions = await getImageDimensions(uri);
  const uploadUri = await encode(uri, upload, dimensions)
    .catch(() =>
      upload.format === 'webp'
        ? encode(uri, { ...upload, format: 'jpeg', quality: 0.55 }, dimensions)
        : uri,
    )
    .catch(() => uri);
  return { uploadUri };
};
