import { ValidationError } from '@shared/errors/app.error';
import { errorMessage } from '@shared/errors/error-message';
import { fetchWithTimeout } from '@shared/http/fetch-with-timeout';
import { assertEntityId, assertLang, escapeSparqlLiteral, isLang } from '@shared/http/wikidata-ids';
import { logger } from '@shared/logger/logger';
import { wikimediaHttps } from '@shared/media/wikimedia-https';
import { haversineDistanceMeters } from '@shared/utils/haversine';

const USER_AGENT = 'Musaium/1.0 (https://musaium.com; contact@musaium.com)';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
const DEFAULT_TIMEOUT_MS = 5_000;
const COORDS_MATCH_RADIUS_M = 500;

export interface WikidataMuseumMatch {
  qid: string;
  label: string;
  confidence: 'high' | 'medium' | 'low';
  method: 'name+city' | 'name+coords' | 'name-only';
}

export interface WikidataMuseumFacts {
  qid: string;
  label: string;
  summary: string | null;
  website: string | null;
  phone: string | null;
  imageUrl: string | null;
  wikipediaTitle: string | null;
}

export interface WikidataMuseumClient {
  findMuseumQid(input: {
    name: string;
    lat?: number;
    lng?: number;
    locale: string;
  }): Promise<WikidataMuseumMatch | null>;

  fetchFacts(input: { qid: string; locale: string }): Promise<WikidataMuseumFacts | null>;
}

const wikidataLanguage = (locale: string): string => (isLang(locale) ? locale.toLowerCase() : 'en');

const requestWikidata = async (url: string, accept?: string): Promise<Response> =>
  await fetchWithTimeout(
    url,
    { headers: { 'User-Agent': USER_AGENT, ...(accept ? { Accept: accept } : {}) } },
    DEFAULT_TIMEOUT_MS,
  );

const requestSparql = async (sparql: string): Promise<Response> =>
  await requestWikidata(
    `${WIKIDATA_SPARQL}?query=${encodeURIComponent(sparql)}&format=json`,
    'application/sparql-results+json',
  );

export class HttpWikidataMuseumClient implements WikidataMuseumClient {
  async findMuseumQid(input: {
    name: string;
    lat?: number;
    lng?: number;
    locale: string;
  }): Promise<WikidataMuseumMatch | null> {
    const language = wikidataLanguage(input.locale);
    try {
      const sparqlCandidates = await this.sparqlByLabel(input.name, language);
      if (sparqlCandidates.length > 0) {
        return this.pickBestCandidate(sparqlCandidates, input);
      }
      return await this.searchFallback(input.name, language);
    } catch (err) {
      logger.warn('wikidata_museum_find_qid_error', {
        name: input.name,
        error: errorMessage(err),
      });
      return null;
    }
  }

  async fetchFacts(input: { qid: string; locale: string }): Promise<WikidataMuseumFacts | null> {
    try {
      assertEntityId(input.qid);
    } catch (err) {
      if (err instanceof ValidationError) return null;
      throw err;
    }
    const language = wikidataLanguage(input.locale);
    try {
      const [sparqlFacts, sitelinkTitle] = await Promise.all([
        this.sparqlFacts(input.qid, language),
        this.fetchSitelinkTitle(input.qid, language),
      ]);
      if (!sparqlFacts) return null;
      return { ...sparqlFacts, wikipediaTitle: sitelinkTitle };
    } catch (err) {
      logger.warn('wikidata_museum_fetch_facts_error', {
        qid: input.qid,
        error: errorMessage(err),
      });
      return null;
    }
  }

  private async sparqlByLabel(
    name: string,
    language: string,
  ): Promise<{ qid: string; label: string; lat?: number; lng?: number }[]> {
    assertLang(language);
    const safeName = escapeSparqlLiteral(name);
    const sparql = `
      SELECT ?item ?itemLabel ?coord WHERE {
        ?item wdt:P31/wdt:P279* wd:Q33506 .
        ?item rdfs:label "${safeName}"@${language} .
        OPTIONAL { ?item wdt:P625 ?coord. }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "${language},en". }
      }
      LIMIT 5`;

    const res = await requestSparql(sparql);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      results: {
        bindings: {
          item: { value: string };
          itemLabel?: { value: string };
          coord?: { value: string };
        }[];
      };
    };

    return data.results.bindings
      .map((b) => {
        const qidMatch = /Q\d+$/.exec(b.item.value);
        if (!qidMatch) return null;
        const coord = parseWktPoint(b.coord?.value);
        return {
          qid: qidMatch[0],
          label: b.itemLabel?.value ?? name,
          ...(coord ?? {}),
        };
      })
      .filter((x): x is { qid: string; label: string; lat?: number; lng?: number } => x !== null);
  }

  private pickBestCandidate(
    candidates: { qid: string; label: string; lat?: number; lng?: number }[],
    input: { lat?: number; lng?: number },
  ): WikidataMuseumMatch {
    if (candidates.length === 1) {
      return {
        qid: candidates[0].qid,
        label: candidates[0].label,
        confidence: 'high',
        method: 'name+city',
      };
    }
    if (input.lat != null && input.lng != null) {
      const lat = input.lat;
      const lng = input.lng;
      const geo = candidates
        .filter(
          (c): c is { qid: string; label: string; lat: number; lng: number } =>
            c.lat != null && c.lng != null,
        )
        .map((c) => ({
          ...c,
          dist: haversineDistanceMeters(lat, lng, c.lat, c.lng),
        }))
        .filter((c) => c.dist < COORDS_MATCH_RADIUS_M)
        .sort((a, b) => a.dist - b.dist);
      const best = geo.at(0);
      if (best) {
        return { qid: best.qid, label: best.label, confidence: 'high', method: 'name+coords' };
      }
    }
    return {
      qid: candidates[0].qid,
      label: candidates[0].label,
      confidence: 'medium',
      method: 'name-only',
    };
  }

  private async searchFallback(
    name: string,
    language: string,
  ): Promise<WikidataMuseumMatch | null> {
    const params = new URLSearchParams({
      action: 'wbsearchentities',
      search: name,
      language,
      type: 'item',
      limit: '3',
      format: 'json',
    });
    const res = await requestWikidata(`${WIKIDATA_API}?${params.toString()}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      search: { id: string; label: string; description?: string }[];
    };
    const first = data.search.at(0);
    if (!first) return null;
    return { qid: first.id, label: first.label, confidence: 'low', method: 'name-only' };
  }

  private async sparqlFacts(
    qid: string,
    language: string,
  ): Promise<Omit<WikidataMuseumFacts, 'wikipediaTitle'> | null> {
    assertEntityId(qid);
    assertLang(language);
    const sparql = `
      SELECT ?itemLabel ?description ?website ?phone ?image WHERE {
        BIND(wd:${qid} AS ?item)
        OPTIONAL { ?item schema:description ?description . FILTER(LANG(?description) = "${language}") }
        OPTIONAL { ?item wdt:P856 ?website. }
        OPTIONAL { ?item wdt:P1329 ?phone. }
        OPTIONAL { ?item wdt:P18 ?image. }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "${language},en". }
      }
      LIMIT 1`;
    const res = await requestSparql(sparql);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results: { bindings: Record<string, { value: string } | undefined>[] };
    };
    const row = data.results.bindings.at(0);
    if (!row) return null;
    const get = (k: string): string | null => row[k]?.value ?? null;
    return {
      qid,
      label: get('itemLabel') ?? qid,
      summary: get('description'),
      website: get('website'),
      phone: get('phone'),
      imageUrl: wikimediaHttps(get('image')),
    };
  }

  private async fetchSitelinkTitle(qid: string, language: string): Promise<string | null> {
    assertEntityId(qid);
    assertLang(language);
    const site = `${language}wiki`;
    const params = new URLSearchParams({
      action: 'wbgetentities',
      ids: qid,
      props: 'sitelinks',
      sitefilter: site,
      format: 'json',
    });
    const res = await requestWikidata(`${WIKIDATA_API}?${params.toString()}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      entities?: Record<string, { sitelinks?: Record<string, { title?: string }> }>;
    };
    return data.entities?.[qid]?.sitelinks?.[site]?.title ?? null;
  }
}

function parseWktPoint(value: string | undefined): { lat: number; lng: number } | null {
  if (!value) return null;
  const m = /^Point\(([-0-9.]+) ([-0-9.]+)\)$/.exec(value);
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}
