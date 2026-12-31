import { parseS3Ref, saveS3Object } from '@modules/chat/adapters/secondary/storage/s3-object';
import { httpPut } from '@modules/chat/adapters/secondary/storage/s3-operations';
import { makeS3Config } from 'tests/helpers/chat/s3-config.fixtures';

jest.mock('@modules/chat/adapters/secondary/storage/s3-operations', () => ({
  ...jest.requireActual<object>('@modules/chat/adapters/secondary/storage/s3-operations'),
  httpPut: jest.fn().mockResolvedValue(undefined),
}));

describe('parseS3Ref', () => {
  it.each([
    ['s3://chat-audios/2026/05/a.mp3', { key: 'chat-audios/2026/05/a.mp3' }],
    ['s3://', null],
    ['local-audio://a.mp3', null],
    ['https://cdn.example/a.mp3', null],
  ])('reads %s', (ref, expected) => {
    expect(parseS3Ref(ref)).toEqual(expected);
  });
});

describe('saveS3Object', () => {
  const object = {
    folders: ['chat-images', 'user-4'],
    extension: 'png',
    body: Buffer.from('photo'),
    contentType: 'image/png',
  };

  it('files a new object by folder, year and month, under the bucket prefix', async () => {
    const ref = await saveS3Object(makeS3Config({ objectKeyPrefix: 'prod' }), object);

    expect(ref).toMatch(
      /^s3:\/\/prod\/chat-images\/user-4\/\d{4}\/(0[1-9]|1[0-2])\/[0-9a-f-]{36}\.png$/,
    );
    const { url } = (httpPut as jest.Mock).mock.calls[0][0] as { url: URL };
    expect(url.pathname).toBe(`/musaium-test/${parseS3Ref(ref)?.key}`);
  });

  it('keeps the key it is given and refuses one that leaves the folder', async () => {
    await expect(saveS3Object(makeS3Config(), { ...object, objectKey: 'a/b.png' })).resolves.toBe(
      's3://a/b.png',
    );
    await expect(
      saveS3Object(makeS3Config(), { ...object, objectKey: '../b.png' }),
    ).rejects.toThrow('path traversal');
  });
});
