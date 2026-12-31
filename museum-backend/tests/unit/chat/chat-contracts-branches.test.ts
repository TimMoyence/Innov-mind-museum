import {
  parsePostMessageRequest,
  parseListSessionsQuery,
  parseReportMessageRequest,
  parseFeedbackMessageRequest,
} from '@modules/chat/adapters/primary/http/chat.contracts';
import { parseCreateSessionRequest } from 'tests/helpers/chat/create-session-request';

describe('parseCreateSessionRequest — branch coverage', () => {
  it('throws when payload is not an object', () => {
    expect(() => parseCreateSessionRequest('string')).toThrow('Payload must be an object');
    expect(() => parseCreateSessionRequest(null)).toThrow('Payload must be an object');
    expect(() => parseCreateSessionRequest([])).toThrow('Payload must be an object');
  });

  it('accepts empty object', () => {
    const result = parseCreateSessionRequest({});
    expect(result).toEqual({});
  });

  it('parses museumMode as boolean string "true"', () => {
    const result = parseCreateSessionRequest({ museumMode: 'true' });
    expect(result.museumMode).toBe(true);
  });

  it('parses museumMode as boolean string "false"', () => {
    const result = parseCreateSessionRequest({ museumMode: 'false' });
    expect(result.museumMode).toBe(false);
  });

  it('throws for museumMode with invalid string value', () => {
    expect(() => parseCreateSessionRequest({ museumMode: 'yes' })).toThrow('must be a boolean');
  });

  it('throws for museumMode with non-boolean/string type', () => {
    expect(() => parseCreateSessionRequest({ museumMode: 42 })).toThrow('must be a boolean');
  });

  it('parses museumId as number', () => {
    const result = parseCreateSessionRequest({ museumId: 5 });
    expect(result.museumId).toBe(5);
  });

  it('parses museumId as numeric string', () => {
    const result = parseCreateSessionRequest({ museumId: '7' });
    expect(result.museumId).toBe(7);
  });

  it('throws for museumId that is not a positive integer', () => {
    expect(() => parseCreateSessionRequest({ museumId: -1 })).toThrow(
      'museumId must be a positive integer',
    );
    expect(() => parseCreateSessionRequest({ museumId: 0 })).toThrow(
      'museumId must be a positive integer',
    );
    expect(() => parseCreateSessionRequest({ museumId: 1.5 })).toThrow(
      'museumId must be a positive integer',
    );
  });

  it('throws for museumId with non-numeric value', () => {
    expect(() => parseCreateSessionRequest({ museumId: 'abc' })).toThrow('must be a number');
  });

  it('handles null/empty values as undefined', () => {
    const result = parseCreateSessionRequest({ locale: null, museumMode: null, userId: '' });
    expect(result.locale).toBeUndefined();
    expect(result.museumMode).toBeUndefined();
    expect(result.userId).toBeUndefined();
  });

  it('throws when locale is not a string', () => {
    expect(() => parseCreateSessionRequest({ locale: 123 })).toThrow('locale must be a string');
  });

  it('throws when userId is not a number', () => {
    expect(() => parseCreateSessionRequest({ userId: true })).toThrow('must be a number');
  });
});

describe('parsePostMessageRequest — branch coverage', () => {
  it('throws for non-object payload', () => {
    expect(() => parsePostMessageRequest(42)).toThrow('Payload must be an object');
  });

  it('accepts minimal payload', () => {
    const result = parsePostMessageRequest({});
    expect(result.text).toBeUndefined();
    expect(result.image).toBeUndefined();
    expect(result.context).toBeUndefined();
  });

  it('parses text and image', () => {
    const result = parsePostMessageRequest({ text: 'hello', image: 'https://img.jpg' });
    expect(result.text).toBe('hello');
    expect(result.image).toBe('https://img.jpg');
  });

  it('throws when context is not an object', () => {
    expect(() => parsePostMessageRequest({ context: 'bad' })).toThrow('context must be an object');
    expect(() => parsePostMessageRequest({ context: [1, 2] })).toThrow('context must be an object');
  });

  it('parses context with all fields', () => {
    const result = parsePostMessageRequest({
      context: {
        location: 'Room A',
        museumMode: true,
        guideLevel: 'expert',
        locale: 'fr',
      },
    });
    expect(result.context).toEqual({
      location: 'Room A',
      museumMode: true,
      guideLevel: 'expert',
      locale: 'fr',
    });
  });

  it('throws when context.guideLevel is not a string', () => {
    expect(() => parsePostMessageRequest({ context: { guideLevel: 123 } })).toThrow(
      'context.guideLevel must be a string',
    );
  });

  it('throws when context.guideLevel is invalid value', () => {
    expect(() => parsePostMessageRequest({ context: { guideLevel: 'master' } })).toThrow(
      'must be beginner, intermediate, or expert',
    );
  });

  it('accepts null/empty guideLevel as undefined', () => {
    const result = parsePostMessageRequest({ context: { guideLevel: null } });
    expect(result.context?.guideLevel).toBeUndefined();

    const result2 = parsePostMessageRequest({ context: { guideLevel: '' } });
    expect(result2.context?.guideLevel).toBeUndefined();
  });

  it('parses context.museumMode as string "true"/"false"', () => {
    const result = parsePostMessageRequest({ context: { museumMode: 'true' } });
    expect(result.context?.museumMode).toBe(true);

    const result2 = parsePostMessageRequest({ context: { museumMode: 'false' } });
    expect(result2.context?.museumMode).toBe(false);
  });

  it('throws for context.museumMode with invalid type', () => {
    expect(() => parsePostMessageRequest({ context: { museumMode: 42 } })).toThrow(
      'must be a boolean',
    );
  });

  it('throws when text is not a string', () => {
    expect(() => parsePostMessageRequest({ text: 123 })).toThrow('text must be a string');
  });

  it('throws when image is not a string', () => {
    expect(() => parsePostMessageRequest({ image: true })).toThrow('image must be a string');
  });
});

describe('parseListSessionsQuery — branch coverage', () => {
  it('throws for non-object input', () => {
    expect(() => parseListSessionsQuery(null)).toThrow('Query must be an object');
  });

  it('accepts empty query', () => {
    const result = parseListSessionsQuery({});
    expect(result.cursor).toBeUndefined();
    expect(result.limit).toBeUndefined();
  });

  it('parses cursor and limit', () => {
    const result = parseListSessionsQuery({ cursor: 'abc', limit: '10' });
    expect(result.cursor).toBe('abc');
    expect(result.limit).toBe(10);
  });

  it('throws when cursor is not a string', () => {
    expect(() => parseListSessionsQuery({ cursor: 123 })).toThrow('cursor must be a string');
  });

  it('throws when limit is invalid type', () => {
    expect(() => parseListSessionsQuery({ limit: true })).toThrow('limit must be a number');
  });

  it('handles limit as number', () => {
    const result = parseListSessionsQuery({ limit: 25 });
    expect(result.limit).toBe(25);
  });

  it('handles limit as empty string', () => {
    const result = parseListSessionsQuery({ limit: '' });
    expect(result.limit).toBeUndefined();
  });
});

describe('parseReportMessageRequest — branch coverage', () => {
  it('throws for non-object payload', () => {
    expect(() => parseReportMessageRequest(null)).toThrow('Payload must be an object');
  });

  it('throws when reason is missing', () => {
    expect(() => parseReportMessageRequest({})).toThrow('reason is required');
  });

  it('throws when reason is empty string', () => {
    expect(() => parseReportMessageRequest({ reason: '  ' })).toThrow('reason is required');
  });

  it('throws when reason is not an allowed value', () => {
    expect(() => parseReportMessageRequest({ reason: 'spam' })).toThrow(
      'reason must be offensive, inaccurate, inappropriate, or other',
    );
  });

  it('parses valid reason without comment', () => {
    const result = parseReportMessageRequest({ reason: 'offensive' });
    expect(result.reason).toBe('offensive');
    expect(result.comment).toBeUndefined();
  });

  it('parses all valid reasons', () => {
    for (const reason of ['offensive', 'inaccurate', 'inappropriate', 'other']) {
      const result = parseReportMessageRequest({ reason });
      expect(result.reason).toBe(reason);
    }
  });

  it('parses valid reason with comment', () => {
    const result = parseReportMessageRequest({ reason: 'inaccurate', comment: 'Wrong date' });
    expect(result.comment).toBe('Wrong date');
  });

  it('throws when comment exceeds 500 chars', () => {
    const longComment = 'a'.repeat(501);
    expect(() => parseReportMessageRequest({ reason: 'other', comment: longComment })).toThrow(
      'comment must be 500 characters or fewer',
    );
  });

  it('accepts comment at exactly 500 chars', () => {
    const comment = 'a'.repeat(500);
    const result = parseReportMessageRequest({ reason: 'other', comment });
    expect(result.comment).toBe(comment);
  });

  it('throws when reason is not a string', () => {
    expect(() => parseReportMessageRequest({ reason: 42 })).toThrow('reason is required');
  });
});

describe('parseFeedbackMessageRequest — branch coverage', () => {
  it('throws for non-object payload', () => {
    expect(() => parseFeedbackMessageRequest(null)).toThrow('Payload must be an object');
    expect(() => parseFeedbackMessageRequest('string')).toThrow('Payload must be an object');
    expect(() => parseFeedbackMessageRequest([])).toThrow('Payload must be an object');
  });

  it('throws when value is missing', () => {
    expect(() => parseFeedbackMessageRequest({})).toThrow('value is required');
  });

  it('throws when value is empty string', () => {
    expect(() => parseFeedbackMessageRequest({ value: '  ' })).toThrow('value is required');
  });

  it('throws when value is not a string', () => {
    expect(() => parseFeedbackMessageRequest({ value: 42 })).toThrow('value is required');
  });

  it('throws when value is not positive or negative', () => {
    expect(() => parseFeedbackMessageRequest({ value: 'neutral' })).toThrow(
      'value must be positive or negative',
    );
  });

  it('parses positive value', () => {
    const result = parseFeedbackMessageRequest({ value: 'positive' });
    expect(result).toEqual({ value: 'positive' });
  });

  it('parses negative value', () => {
    const result = parseFeedbackMessageRequest({ value: 'negative' });
    expect(result).toEqual({ value: 'negative' });
  });
});
