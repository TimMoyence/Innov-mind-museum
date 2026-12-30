import type { DailyArtwork } from '@/features/daily-art/infrastructure/dailyArtApi';

export const makeDailyArtwork = (overrides: Partial<DailyArtwork> = {}): DailyArtwork => ({
  title: 'La Grande Vague de Kanagawa',
  artist: 'Hokusai',
  year: '1831',
  imageUrl: 'https://example.test/vague.jpg',
  description: 'Une vague géante menace trois barques.',
  funFact: 'Le mont Fuji apparaît au creux de la vague.',
  museum: 'Musée Guimet',
  ...overrides,
});
