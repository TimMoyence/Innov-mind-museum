import http from 'http';

import { S3CompatibleImageStorage } from '@modules/chat/adapters/secondary/storage/image-storage.s3';

import type { AddressInfo } from 'node:net';

const config = {
  endpoint: 'https://storage.example.com',
  region: 'auto',
  bucket: 'museum-private',
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key',
  signedUrlTtlSeconds: 900,
};

interface CapturedRequest {
  method: string;
  path: string;
  body: string;
}

const PROD_LIST_XML = `<?xml version="1.0" encoding="UTF-8"?>
  <ListBucketResult>
    <IsTruncated>false</IsTruncated>
    <Contents><Key>chat-images/2026/05/user-42/session-1/aaa.png</Key></Contents>
    <Contents><Key>chat-images/2026/05/user-42/session-2/bbb.jpg</Key></Contents>
    <Contents><Key>chat-images/2026/05/user-420/session-9/ccc.png</Key></Contents>
  </ListBucketResult>`;

async function requestsOf(
  act: (storage: S3CompatibleImageStorage) => Promise<void>,
): Promise<CapturedRequest[]> {
  const requests: CapturedRequest[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      requests.push({
        method: req.method ?? '',
        path: req.url ?? '',
        body: Buffer.concat(chunks).toString('utf8'),
      });
      res.statusCode = 200;
      res.end(req.method === 'GET' ? PROD_LIST_XML : '');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  try {
    const { port } = server.address() as AddressInfo;
    await act(
      new S3CompatibleImageStorage({
        ...config,
        endpoint: `http://127.0.0.1:${String(port)}`,
        requestTimeoutMs: 5000,
      }),
    );
  } finally {
    server.close();
  }
  return requests;
}

describe('S3CompatibleImageStorage.deleteByRef', () => {
  it('removes this photo only, and ignores an address that is not ours', async () => {
    const requests = await requestsOf(async (storage) => {
      await storage.deleteByRef('s3://chat-images/user-42/a.png');
      await storage.deleteByRef('https://musee.fr/photo.png');
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe('POST');
    expect(requests[0].body.match(/<Key>[^<]*<\/Key>/g)).toEqual([
      '<Key>chat-images/user-42/a.png</Key>',
    ]);
  });
});

describe('S3CompatibleImageStorage.deleteByPrefix — production layout (B4 / R7)', () => {
  it('deletes only /user-42/ keys and leaves the user-420 decoy untouched', async () => {
    const requests = await requestsOf(async (storage) => {
      await storage.deleteByPrefix(42);
    });

    const deleteBodies = requests
      .filter((r) => r.method === 'POST' && r.path.includes('?delete='))
      .map((r) => r.body)
      .join('\n');

    expect(deleteBodies).toContain('chat-images/2026/05/user-42/session-1/aaa.png');
    expect(deleteBodies).toContain('chat-images/2026/05/user-42/session-2/bbb.jpg');

    expect(deleteBodies).not.toContain('chat-images/2026/05/user-420/session-9/ccc.png');
  });
});
