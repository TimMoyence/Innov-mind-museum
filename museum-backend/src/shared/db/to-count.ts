export const toCount = (raw: string | undefined): number => Number.parseInt(raw ?? '0', 10);
