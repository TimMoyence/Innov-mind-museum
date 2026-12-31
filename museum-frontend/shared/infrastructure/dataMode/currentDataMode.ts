export type ResolvedDataMode = 'low' | 'normal';

let currentMode: ResolvedDataMode = 'normal';

export const getCurrentDataMode = (): ResolvedDataMode => currentMode;

export const setCurrentDataMode = (mode: ResolvedDataMode): void => {
  currentMode = mode;
};
