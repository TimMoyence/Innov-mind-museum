import { render } from '@testing-library/react';
import { ImageBitmapLoader } from 'three';
import { vi } from 'vitest';

import { createStream } from '@/components/visite/flux';
import Visite from '@/components/visite/Visite';
import type { Locale } from '@/lib/i18n';

const blankPen = () =>
  new Proxy(
    { canvas: document.createElement('canvas') },
    {
      get: (target, key) =>
        key === 'canvas' ? target.canvas : () => ({ addColorStop: () => undefined }),
      set: () => true,
    },
  );

export const useBlankPen = () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => blankPen() as unknown as RenderingContext,
  );
};

export const stubStream = () => {
  vi.spyOn(ImageBitmapLoader.prototype, 'loadAsync').mockResolvedValue({
    width: 1,
    height: 1,
    close: () => undefined,
  });
  return createStream();
};

export const useTimeZone = (timeZone: string) => {
  const options = new Intl.DateTimeFormat().resolvedOptions();
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    ...options,
    timeZone,
  });
};

export const useReducedMotion = (reduced: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
};

let watched: { element: Element; notify: (visible: boolean) => void }[] = [];

export const installIntersections = () => {
  watched = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(element: Element) {
        watched.push({
          element,
          notify: (visible) => {
            this.callback(
              [
                {
                  target: element,
                  isIntersecting: visible,
                } as unknown as IntersectionObserverEntry,
              ],
              this as unknown as IntersectionObserver,
            );
          },
        });
      }
      disconnect() {
        return undefined;
      }
      unobserve() {
        return undefined;
      }
    },
  );
};

export const look = (artworkId: string, visible: boolean) => {
  for (const { element, notify } of watched) if (element.id === artworkId) notify(visible);
};

export const renderVisite = (locale: Locale = 'fr') =>
  render(
    <Visite locale={locale}>
      <p>Télécharger Musaium</p>
    </Visite>,
  );
