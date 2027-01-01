import { invalidInput } from '@shared/errors/app.error';

import { parseStringParam } from './parseStringParam';

import type { Request } from 'express';

const DECIMAL_ID = /^[1-9]\d*$/;
const LARGEST_ID = 2_147_483_647;

export function idParam(req: Request): number {
  const written = parseStringParam(req, 'id') ?? '';
  const id = DECIMAL_ID.test(written) ? Number(written) : 0;
  if (id < 1 || id > LARGEST_ID) throw invalidInput('Invalid ID');
  return id;
}
