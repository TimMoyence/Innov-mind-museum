import type { ImageSourcePhoto } from '@modules/chat/domain/ports/image-source.port';
import type { UnsplashClient } from '@modules/chat/adapters/secondary/search/unsplash.client';

export function makeUnsplashPhoto(overrides: Partial<ImageSourcePhoto> = {}): ImageSourcePhoto {
  return {
    url: 'https://unsplash.com/photo1.jpg',
    thumbnailUrl: 'https://unsplash.com/photo1_thumb.jpg',
    caption: 'Mona Lisa',
    width: 1920,
    height: 1080,
    photographerName: 'Test Photographer',
    ...overrides,
  };
}

export const makeUnsplashApiResult = (overrides: Record<string, unknown> = {}) => ({
  urls: {
    regular: 'https://img.unsplash.com/regular.jpg',
  },
  description: 'Mona Lisa',
  alt_description: 'oil on canvas',
  width: 1920,
  height: 1080,
  user: { name: 'Jane Doe' },
  ...overrides,
});

export function makeUnsplashClientMock(
  photos: ImageSourcePhoto[] = [],
): jest.Mocked<UnsplashClient> {
  return {
    searchPhotos: jest.fn().mockResolvedValue(photos),
  } as unknown as jest.Mocked<UnsplashClient>;
}
