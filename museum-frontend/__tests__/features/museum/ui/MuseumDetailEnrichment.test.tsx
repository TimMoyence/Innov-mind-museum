import '../../../helpers/test-utils';
import { render, screen } from '@testing-library/react-native';

import type { UseMuseumEnrichmentStatus } from '@/features/museum/application/useMuseumEnrichment';
import type { MuseumEnrichmentView } from '@/features/museum/infrastructure/museumApi';
import { MuseumDetailEnrichment } from '@/features/museum/ui/MuseumDetailEnrichment';
import { makeMuseumEnrichmentView } from '../../../helpers/factories/museum.factories';

const renderEnrichment = (
  data: MuseumEnrichmentView | null,
  status: UseMuseumEnrichmentStatus = 'ready',
) => {
  render(
    <MuseumDetailEnrichment enrichment={{ data, status, refresh: jest.fn() }} hasPhoto={false} />,
  );
};

const RECORDS = [
  'museum.admission',
  'museum.collections',
  'museum.exhibitions',
  'museum.accessibility',
];

describe('QA-06 — MuseumDetailEnrichment rich sections (R5/R6)', () => {
  it.each([
    ['museum.admission', { admissionFees: { adult: '6 €' } }],
    ['museum.collections', { collections: { highlights: ['Préhistoire', 'XVIIIe siècle'] } }],
    ['museum.exhibitions', { currentExhibitions: { now: 'Cimabue' } }],
    ['museum.accessibility', { accessibility: { wheelchairAccess: true } }],
  ])('renders %s when it is known', (title, known) => {
    renderEnrichment(makeMuseumEnrichmentView(known));
    expect(screen.queryByText(title)).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['empty', {}],
    ['made of nulls', { adult: null, child: { from: null } }],
    ['a list', ['6 €']],
  ])('hides every rich section when the records are %s', (_name, record) => {
    const value = record as Record<string, unknown> | null;
    renderEnrichment(
      makeMuseumEnrichmentView({
        summary: 'Some summary.',
        admissionFees: value,
        collections: value,
        currentExhibitions: value,
        accessibility: value,
      }),
    );
    expect(screen.queryByText('Some summary.')).not.toBeNull();
    for (const title of RECORDS) expect(screen.queryByText(title)).toBeNull();
  });

  it('writes a nested record in words', () => {
    renderEnrichment(
      makeMuseumEnrichmentView({
        admissionFees: { fullPrice: '6 €', free_days: ['Mon', 'Tue'], child: { under18: 0 } },
      }),
    );
    expect(screen.queryByText('Full price : 6 €')).not.toBeNull();
    expect(screen.queryByText('Free days : Mon, Tue')).not.toBeNull();
    expect(screen.queryByText('Child : Under18 : 0')).not.toBeNull();
  });
});

describe('QA-06 — MuseumDetailEnrichment states (R8/R9/R10)', () => {
  it('renders a structured skeleton (testID) while loading with no data yet', () => {
    renderEnrichment(null, 'loading');
    expect(screen.queryByTestId('museum-detail-skeleton')).not.toBeNull();
  });

  it('says that nothing more is known when resolved with no data', () => {
    renderEnrichment(makeMuseumEnrichmentView());
    expect(
      screen.queryByText('museumDirectory.enrichment.additional_info_unavailable'),
    ).not.toBeNull();
  });

  it('says that the loading failed, not that nothing is known', () => {
    renderEnrichment(null, 'error');
    expect(screen.queryByText('museumDirectory.enrichment.failed_title')).not.toBeNull();
    expect(screen.queryByText('museumDirectory.enrichment.additional_info_unavailable')).toBeNull();
  });
});
