import { sanitizePromptInput } from '@shared/validation/input';

import type { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';
import type {
  ArtworkFacts,
  GradedFact,
  MuseumFacts,
} from '@modules/knowledge-extraction/domain/web-page/web-page.types';

const MAX_BLOCK_LENGTH = 1500;
const MAX_MUSEUMS = 2;
const ESTABLISHED_NOTE = 70;
const HEADER =
  '[LOCAL KNOWLEDGE]\nFacts read on web pages. Present what is marked "to confirm" as unconfirmed.';

const LABELS: Record<keyof (ArtworkFacts & MuseumFacts), string> = {
  title: 'Title',
  artist: 'Artist',
  date: 'Date',
  period: 'Period',
  technique: 'Technique',
  dimensions: 'Dimensions',
  location: 'Location',
  description: 'Description',
  context: 'Context',
  name: 'Museum',
  openingHours: 'Hours',
  admissionFees: 'Fees',
  currentExhibitions: 'Current exhibitions',
  collections: 'Collections',
  accessibility: 'Accessibility',
};

export const isEstablished = ({ note }: GradedFact): boolean => note >= ESTABLISHED_NOTE;

const onOneLine = (value: string): string =>
  sanitizePromptInput(value.replace(/\s+/g, ' '), Infinity)
    .replace(/[[［]/g, '(')
    .replace(/[\]］]/g, ')');

export const formatFact = (fact: GradedFact): string =>
  `[${isEstablished(fact) ? 'established' : 'to confirm'}] ${LABELS[fact.field as keyof typeof LABELS]}: ${onOneLine(fact.value)}`;

function formatMuseum(museum: MuseumEnrichment): string {
  const lines: string[] = [`[established] Museum: "${onOneLine(museum.name)}"`];
  if (museum.website) lines.push(`  Website: ${onOneLine(museum.website)}`);
  const rawHours = museum.openingHours?.raw;
  if (typeof rawHours === 'string') lines.push(`  Hours: ${sanitizePromptInput(rawHours, 255)}`);
  else if (museum.openingHours) lines.push(`  Hours: ${JSON.stringify(museum.openingHours)}`);
  return lines.join('\n');
}

export function buildLocalKnowledgeBlock(
  subjects: readonly GradedFact[][],
  museums: readonly MuseumEnrichment[],
): string {
  const facts = subjects.flat();
  const hoursAreEstablished = facts.some(
    (fact) => fact.field === 'openingHours' && isEstablished(fact),
  );
  const entries = [
    ...facts.filter(isEstablished).map(formatFact),
    ...(hoursAreEstablished ? [] : museums.slice(0, MAX_MUSEUMS).map(formatMuseum)),
    ...facts.filter((fact) => !isEstablished(fact)).map(formatFact),
  ];
  if (entries.length === 0) return '';
  return entries.reduce(
    (block, entry) =>
      block.length + 1 + entry.length <= MAX_BLOCK_LENGTH ? `${block}\n${entry}` : block,
    HEADER,
  );
}
