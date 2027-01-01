import 'dotenv/config';
import 'reflect-metadata';

import { AppDataSource } from '@data/db/data-source';
import { ArtworkKnowledge } from '@modules/knowledge-extraction/domain/artwork-knowledge/artwork-knowledge.entity';

interface ArtworkSeed {
  title: string;
  artist: string | null;
  period: string | null;
  locale: string;
}

const ARTWORKS: ArtworkSeed[] = [
  {
    title: 'Mona Lisa',
    artist: 'Leonardo da Vinci',
    period: 'Renaissance',
    locale: 'en',
  },
  {
    title: 'Winged Victory of Samothrace',
    artist: null,
    period: 'Hellenistic',
    locale: 'en',
  },
  {
    title: 'Venus de Milo',
    artist: 'Alexandros of Antioch',
    period: 'Hellenistic',
    locale: 'en',
  },
  {
    title: 'Liberty Leading the People',
    artist: 'Eugene Delacroix',
    period: 'Romanticism',
    locale: 'en',
  },
  {
    title: 'Starry Night Over the Rhone',
    artist: 'Vincent van Gogh',
    period: 'Post-Impressionism',
    locale: 'en',
  },
  {
    title: 'Olympia',
    artist: 'Edouard Manet',
    period: 'Realism / Early Modernism',
    locale: 'en',
  },
  {
    title: 'Bal du moulin de la Galette',
    artist: 'Pierre-Auguste Renoir',
    period: 'Impressionism',
    locale: 'en',
  },
  {
    title: 'The Night Watch',
    artist: 'Rembrandt van Rijn',
    period: 'Dutch Golden Age',
    locale: 'en',
  },
  {
    title: 'The Milkmaid',
    artist: 'Johannes Vermeer',
    period: 'Dutch Golden Age',
    locale: 'en',
  },
  {
    title: 'Girl with a Pearl Earring',
    artist: 'Johannes Vermeer',
    period: 'Dutch Golden Age',
    locale: 'en',
  },
  {
    title: 'The Scream',
    artist: 'Edvard Munch',
    period: 'Expressionism',
    locale: 'en',
  },
  {
    title: 'The Starry Night',
    artist: 'Vincent van Gogh',
    period: 'Post-Impressionism',
    locale: 'en',
  },
  {
    title: 'The Persistence of Memory',
    artist: 'Salvador Dali',
    period: 'Surrealism',
    locale: 'en',
  },
  {
    title: "Les Demoiselles d'Avignon",
    artist: 'Pablo Picasso',
    period: 'Proto-Cubism',
    locale: 'en',
  },
  {
    title: 'The Birth of Venus',
    artist: 'Sandro Botticelli',
    period: 'Renaissance',
    locale: 'en',
  },
  {
    title: 'Primavera',
    artist: 'Sandro Botticelli',
    period: 'Renaissance',
    locale: 'en',
  },
  {
    title: 'Las Meninas',
    artist: 'Diego Velazquez',
    period: 'Baroque',
    locale: 'en',
  },
  {
    title: 'Guernica',
    artist: 'Pablo Picasso',
    period: 'Cubism / Surrealism',
    locale: 'en',
  },
  {
    title: 'Sunflowers',
    artist: 'Vincent van Gogh',
    period: 'Post-Impressionism',
    locale: 'en',
  },
  {
    title: 'The Creation of Adam',
    artist: 'Michelangelo',
    period: 'High Renaissance',
    locale: 'en',
  },
  {
    title: 'A Sunday Afternoon on the Island of La Grande Jatte',
    artist: 'Georges Seurat',
    period: 'Neo-Impressionism / Pointillism',
    locale: 'en',
  },
  {
    title: 'American Gothic',
    artist: 'Grant Wood',
    period: 'Regionalism',
    locale: 'en',
  },
  {
    title: 'David',
    artist: 'Michelangelo',
    period: 'High Renaissance',
    locale: 'en',
  },
  {
    title: 'Water Lilies (Nympheas)',
    artist: 'Claude Monet',
    period: 'Impressionism',
    locale: 'en',
  },
  {
    title: 'The Weeping Woman',
    artist: 'Pablo Picasso',
    period: 'Cubism',
    locale: 'en',
  },
  {
    title: 'Washington Crossing the Delaware',
    artist: 'Emanuel Leutze',
    period: 'Romanticism',
    locale: 'en',
  },
];

async function main(): Promise<void> {
  await AppDataSource.initialize();
  console.log('Database connected.');

  const artworkRepo = AppDataSource.getRepository(ArtworkKnowledge);
  const artworkResult = await artworkRepo
    .createQueryBuilder()
    .insert()
    .into(ArtworkKnowledge)
    .values(ARTWORKS)
    .orIgnore()
    .execute();

  const artworksInserted = artworkResult.identifiers.filter((id) => id?.id != null).length;
  const artworkTotal = await artworkRepo.count();
  console.log(
    `Artworks: seeded ${artworksInserted} new record(s) (${ARTWORKS.length} in seed list, ${artworkTotal} total in DB).`,
  );

  await AppDataSource.destroy();
  console.log('Done.');
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
