import { decideCompression } from '@/features/chat/application/compressionDecision.pure';

describe('decideCompression (pure)', () => {
  it.each([
    ['low', { maxDimensionPx: 1024, format: 'webp', quality: 0.6 }],
    ['normal', { maxDimensionPx: 1600, format: 'jpeg', quality: 0.72 }],
  ] as const)('%s → one upload profile', (mode, upload) => {
    expect(decideCompression(mode)).toEqual({ upload });
  });
});
