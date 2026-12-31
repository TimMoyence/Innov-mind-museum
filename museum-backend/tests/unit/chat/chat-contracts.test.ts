import {
  parseListSessionsQuery,
  parsePostMessageRequest,
} from '@modules/chat/adapters/primary/http/chat.contracts';
import { parseCreateSessionRequest } from 'tests/helpers/chat/create-session-request';

describe('chat.contracts', () => {
  it('parses create-session payload', () => {
    const payload = parseCreateSessionRequest({ locale: 'en-US', museumMode: true });

    expect(payload.locale).toBe('en-US');
    expect(payload.museumMode).toBe(true);
  });

  it('parses post-message payload', () => {
    const payload = parsePostMessageRequest({ text: 'hi', image: 'https://example.com/a.jpg' });

    expect(payload.text).toBe('hi');
    expect(payload.image).toBe('https://example.com/a.jpg');
  });

  it('parses list-sessions query', () => {
    const query = parseListSessionsQuery({ limit: '25', cursor: 'abc' });

    expect(query.limit).toBe(25);
    expect(query.cursor).toBe('abc');
  });
});
