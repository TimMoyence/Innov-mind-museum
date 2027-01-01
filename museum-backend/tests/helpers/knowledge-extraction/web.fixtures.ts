import type {
  ArtworkFacts,
  MuseumFacts,
  PageFacts,
} from '@modules/knowledge-extraction/domain/web-page/web-page.types';
import { makeArtworkFacts, makeMuseumFacts } from './read-page.fixtures';
import { FakeWikidata } from './wikidata.fixtures';

type JsonNode = Record<string, unknown>;

interface AiRequest {
  messages: { role: string; content: string }[];
  response_format?: { json_schema?: { schema?: JsonNode } };
}

const REFUSED_KEYWORDS = ['oneOf', 'allOf', 'not', 'propertyNames', 'patternProperties'];

const isNode = (value: unknown): value is JsonNode => typeof value === 'object' && value !== null;

const schemaRefusal = (node: unknown, atRoot = true): string | null => {
  if (!isNode(node)) return null;
  const refused = REFUSED_KEYWORDS.find((keyword) => keyword in node);
  if (refused) return `'${refused}' is not permitted`;
  if (atRoot && node.type !== 'object') return 'root must be an object';
  if (isNode(node.properties)) {
    if (node.additionalProperties !== false) return 'additionalProperties must be false';
    const required = Array.isArray(node.required) ? node.required : [];
    const missing = Object.keys(node.properties).find((key) => !required.includes(key));
    if (missing) return `'${missing}' must be required`;
  } else if (node.type === 'object') return 'free objects are not permitted';
  for (const child of Object.values(node)) {
    const children = Array.isArray(child) ? child : [child];
    for (const item of children) {
      const nested = isNode(item) && isNode(node.properties) && child === node.properties;
      const refusal = nested
        ? Object.values(item).map((property) => schemaRefusal(property, false))
        : [schemaRefusal(item, false)];
      const found = refusal.find((reason) => reason !== null);
      if (found) return found;
    }
  }
  return null;
};

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export const html = (text: string): Response =>
  new Response(`<html><head><title>Page</title></head><body><p>${text}</p></body></html>`, {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

export const htmlOfBytes = (bytes: number): Response => {
  const open = '<html><head><title>Page</title></head><body><p>Jan van Eyck</p><!--';
  const close = '--></body></html>';
  return new Response(open + 'x'.repeat(bytes - open.length - close.length) + close, {
    headers: { 'content-type': 'text/html' },
  });
};

export const redirect = (location: string): Response =>
  new Response(null, { status: 302, headers: { location } });

export const aboutArtwork = (facts: Partial<ArtworkFacts> = {}): PageFacts => ({
  artwork: makeArtworkFacts(facts),
  museum: null,
});

export const aboutMuseum = (facts: Partial<MuseumFacts> = {}): PageFacts => ({
  artwork: null,
  museum: makeMuseumFacts(facts),
});

export const OFF_TOPIC: PageFacts = { artwork: null, museum: null };

const subjectOf = ({ artwork, museum }: PageFacts): string => {
  if (artwork) return 'artwork';
  return museum ? 'museum' : 'other';
};

export class FakeWeb {
  readonly reads: string[] = [];
  readonly aiRequests: AiRequest[] = [];
  readonly wikidata = new FakeWikidata();
  private readonly realFetch = global.fetch;
  private pages = new Map<string, () => Response>();
  private answer: () => PageFacts | number = () => OFF_TOPIC;

  install(): void {
    global.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (new URL(url).hostname === 'api.openai.com') return this.askAi(init);
      if (new URL(url).hostname === 'www.wikidata.org') return this.wikidata.answer(url);
      this.reads.push(url);
      return this.pages.get(url)?.() ?? new Response('', { status: 404 });
    }) as typeof fetch;
  }

  uninstall(): void {
    global.fetch = this.realFetch;
  }

  reset(): void {
    this.reads.length = 0;
    this.aiRequests.length = 0;
    this.wikidata.reset();
    this.pages = new Map();
    this.answer = () => OFF_TOPIC;
  }

  serve(url: string, page: () => Response): void {
    this.pages.set(url, page);
  }

  aiFinds(answer: PageFacts | number): void {
    this.answer = () => answer;
  }

  private askAi(init?: RequestInit): Response {
    const request = JSON.parse(init?.body as string) as AiRequest;
    this.aiRequests.push(request);
    const refusal = schemaRefusal(request.response_format?.json_schema?.schema);
    if (refusal) return json(400, { error: { message: refusal } });
    const answer = this.answer();
    if (typeof answer === 'number') return json(answer, { error: { message: 'panne' } });
    return json(200, {
      id: 'chatcmpl-1',
      object: 'chat.completion',
      model: 'gpt-4o-mini',
      choices: [
        {
          index: 0,
          finish_reason: 'stop',
          message: {
            role: 'assistant',
            content: JSON.stringify({ subject: subjectOf(answer), ...answer }),
          },
        },
      ],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    });
  }
}
