import { vi } from 'vitest';

export const compile = vi.fn<(canvas: HTMLCanvasElement) => Promise<void>>();
export const readBack = vi.fn<() => Promise<void>>();
export const release = vi.fn();

export class StillRenderer {
  domElement = document.createElement('canvas');
  shadowMap = {};
  setClearColor = vi.fn();
  setPixelRatio = vi.fn();
  setSize = vi.fn();
  render = vi.fn();
  initTexture = vi.fn();
  setRenderTarget = vi.fn();
  debug = { checkShaderErrors: true };
  properties = { get: () => ({}) };
  readRenderTargetPixelsAsync = readBack;
  compileAsync = () => compile(this.domElement);
  dispose = release;
}

export const useStillScreen = () => {
  vi.stubGlobal('innerWidth', 375);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
  release.mockClear();
  readBack.mockResolvedValue(undefined);
  compile.mockResolvedValue(undefined);
};
