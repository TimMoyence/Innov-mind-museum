import type { components } from '@/shared/api/generated/openapi';
import {
  openApiRequest,
  openApiRequestField,
  type OpenApiResponseFor,
} from '@/shared/api/openapiClient';

type Schemas = components['schemas'];
type DirectoryResponse = OpenApiResponseFor<'/api/museums/directory', 'get'>;
type GetMuseumResponse = OpenApiResponseFor<'/api/museums/{idOrSlug}', 'get'>;
type SearchResponse = OpenApiResponseFor<'/api/museums/search', 'get'>;
type DetectMuseumResponse = OpenApiResponseFor<'/api/museums/detect-museum', 'get'>;

export type MuseumDirectoryEntry = DirectoryResponse['museums'][number];

export type MuseumSearchEntry = SearchResponse['museums'][number];

export type MuseumDetail = GetMuseumResponse['museum'];

export type MuseumCategory = MuseumDirectoryEntry['museumType'];

export type ParsedOpeningDay = Schemas['ParsedOpeningDay'];

export type OpeningDay = ParsedOpeningDay['day'];

export type ParsedOpeningHours = Schemas['ParsedOpeningHours'];

export type MuseumEnrichmentView = Schemas['MuseumEnrichmentView'];

export type MuseumEnrichmentResponse =
  | Schemas['MuseumEnrichmentReady']
  | Schemas['MuseumEnrichmentPending'];

export const museumApi = {
  async listMuseumDirectory(opts?: { signal?: AbortSignal }): Promise<MuseumDirectoryEntry[]> {
    return openApiRequestField(
      { path: '/api/museums/directory', method: 'get', signal: opts?.signal },
      'museums',
    );
  },

  async getMuseum(idOrSlug: string): Promise<MuseumDetail> {
    return openApiRequestField(
      { path: '/api/museums/{idOrSlug}', method: 'get', pathParams: { idOrSlug } },
      'museum',
    );
  },

  async searchMuseums(
    params: {
      lat?: number;
      lng?: number;
      radius?: number;
      q?: string;
      bbox?: [number, number, number, number];
    },
    opts?: { signal?: AbortSignal },
  ): Promise<{ museums: MuseumSearchEntry[]; count: number }> {
    const data = await openApiRequest({
      path: '/api/museums/search',
      method: 'get',
      query: {
        lat: params.lat,
        lng: params.lng,
        radius: params.radius,
        q: params.q,
        bbox: params.bbox ? params.bbox.join(',') : undefined,
      },
      signal: opts?.signal,
    });
    return { museums: data.museums, count: data.count };
  },

  async detectMuseum(params: { lat: number; lng: number }): Promise<DetectMuseumResponse> {
    return openApiRequest({
      path: '/api/museums/detect-museum',
      method: 'get',
      query: {
        lat: params.lat,
        lng: params.lng,
      },
    });
  },

  async getEnrichment(museumId: number, locale: string): Promise<MuseumEnrichmentResponse> {
    return openApiRequest<'/api/museums/{id}/enrichment', 'get', 200 | 202>({
      path: '/api/museums/{id}/enrichment',
      method: 'get',
      pathParams: { id: museumId },
      query: { locale },
    });
  },

  async getEnrichmentStatus(
    museumId: number,
    locale: string,
    jobId: string,
  ): Promise<MuseumEnrichmentResponse> {
    return openApiRequest<'/api/museums/{id}/enrichment/status', 'get', 200 | 202>({
      path: '/api/museums/{id}/enrichment/status',
      method: 'get',
      pathParams: { id: museumId },
      query: { locale, jobId },
    });
  },
};
