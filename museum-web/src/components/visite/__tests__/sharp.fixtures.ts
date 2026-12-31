import { createRequire } from 'node:module';

interface Picture {
  metadata: () => Promise<{ width: number; height: number }>;
  extract: (zone: { left: number; top: number; width: number; height: number }) => Picture;
  resize: (size: { width: number; height: number; fit?: 'fill' }) => Picture;
  greyscale: () => Picture;
  raw: () => Picture;
  png: () => Picture;
  toBuffer: () => Promise<Buffer>;
}

const load = createRequire(createRequire(import.meta.url).resolve('next/package.json'));

export const sharp = load('sharp') as (source: string | Buffer) => Picture;

export const differenceBetween = (one: Buffer, other: Buffer) =>
  one.reduce((sum, value, at) => sum + Math.abs(value - (other[at] ?? 0)), 0) / one.length;
