import { ArtworkKnowledge } from '@modules/knowledge-extraction/domain/artwork-knowledge/artwork-knowledge.entity';
import { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';

export function makeArtworkKnowledge(overrides?: Partial<ArtworkKnowledge>): ArtworkKnowledge {
  const artwork = new ArtworkKnowledge();
  artwork.id = overrides?.id ?? '00000000-0000-0000-0000-000000000002';
  artwork.title = overrides?.title ?? 'Mona Lisa';
  artwork.artist = overrides?.artist ?? 'Leonardo da Vinci';
  artwork.period = overrides?.period ?? 'Renaissance';
  artwork.locale = overrides?.locale ?? 'en';
  artwork.createdAt = overrides?.createdAt ?? new Date('2026-04-10T12:00:00Z');
  artwork.updatedAt = overrides?.updatedAt ?? new Date('2026-04-10T12:00:00Z');
  return artwork;
}

export function makeMuseumEnrichment(overrides?: Partial<MuseumEnrichment>): MuseumEnrichment {
  const museum = new MuseumEnrichment();
  museum.id = overrides?.id ?? '00000000-0000-0000-0000-000000000003';
  museum.museumId = overrides?.museumId ?? 1;
  museum.name = overrides?.name ?? 'Louvre Museum';
  museum.openingHours = overrides?.openingHours ?? null;
  museum.admissionFees = overrides?.admissionFees ?? null;
  museum.website = overrides?.website ?? 'https://www.louvre.fr';
  museum.collections = overrides?.collections ?? null;
  museum.currentExhibitions = overrides?.currentExhibitions ?? null;
  museum.accessibility = overrides?.accessibility ?? null;
  museum.locale = overrides?.locale ?? 'en';
  museum.createdAt = overrides?.createdAt ?? new Date('2026-04-10T12:00:00Z');
  museum.updatedAt = overrides?.updatedAt ?? new Date('2026-04-10T12:00:00Z');
  return museum;
}
