import {
  getCurrentDataMode,
  setCurrentDataMode,
} from '@/shared/infrastructure/dataMode/currentDataMode';

describe('currentDataMode', () => {
  it('defaults to normal', () => {
    expect(getCurrentDataMode()).toBe('normal');
  });

  it('updates when setCurrentDataMode is called with a new value', () => {
    setCurrentDataMode('low');
    expect(getCurrentDataMode()).toBe('low');
  });

  it('revient au mode normal', () => {
    setCurrentDataMode('low');
    setCurrentDataMode('normal');
    expect(getCurrentDataMode()).toBe('normal');
  });
});
