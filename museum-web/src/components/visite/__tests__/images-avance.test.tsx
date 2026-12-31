import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Visite from '@/components/visite/Visite';

import {
  installIntersections,
  renderVisite,
  stubPictures,
  useReducedMotion,
  useTimeZone,
} from './visite.fixtures';

const loadingOf = (page: ParentNode) =>
  [...page.querySelectorAll('.visite-oeuvre img')].map((work) => work.getAttribute('loading'));
const previewIn = (page: ParentNode) =>
  /data:image\/avif;base64,[\w+/=]+/.exec(
    page.querySelector('.visite-porte')?.getAttribute('style') ?? '',
  )?.[0] ?? '';
const front = () => {
  const image = document.querySelector('.visite-porte img');
  if (!image) throw new Error('façade absente');
  return image;
};
const ALL = (value: string) => Array.from({ length: 6 }, () => value);

describe('SITE-IMAGES-1 · la façade d’abord, les six œuvres ensuite', () => {
  let pictures: ReturnType<typeof stubPictures>;

  beforeEach(() => {
    installIntersections();
    useReducedMotion(true);
    pictures = stubPictures();
    pictures.loaded.mockReturnValue(false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('SITE-IMAGES-1 · la page reçue montre un aperçu de la façade sans aucune demande', () => {
    const page = new DOMParser().parseFromString(
      renderToString(<Visite locale="fr">fin</Visite>),
      'text/html',
    );

    expect(previewIn(page)).toMatch(/^data:image\/avif;base64,/);
    expect(previewIn(page).length).toBeLessThan(2_500);
    expect(page.querySelector('.visite-porte img')?.getAttribute('fetchpriority')).toBe('high');
    expect(page.querySelector('.visite-porte img')?.getAttribute('loading')).not.toBe('lazy');
    expect(loadingOf(page)).toEqual(ALL('lazy'));
    expect(page.querySelector('link[rel="preload"][as="image"]')).toBeNull();
  });

  it('SITE-IMAGES-1 · aucune œuvre ne prend du débit à la façade', () => {
    renderVisite();

    expect(loadingOf(document)).toEqual(ALL('lazy'));
    expect(document.querySelector('link[rel="preload"][as="image"]')).toBeNull();
  });

  it.each(['load', 'error'])(
    'SITE-IMAGES-1 · façade réglée (%s) : les six œuvres sont demandées sans attendre leur approche',
    (outcome) => {
      renderVisite();
      fireEvent(front(), new Event(outcome));

      expect(loadingOf(document)).toEqual(ALL('eager'));
    },
  );

  it('SITE-IMAGES-1 · façade arrivée avant l’ouverture du script : les six œuvres partent aussitôt', () => {
    pictures.loaded.mockReturnValue(true);
    act(() => {
      renderVisite();
    });

    expect(loadingOf(document)).toEqual(ALL('eager'));
  });

  it('SITE-IMAGES-1 · à Rome, les œuvres attendent la façade des Offices, pas celle du Louvre', () => {
    const visit = <Visite locale="fr">fin</Visite>;
    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = renderToString(visit);
    pictures.loaded.mockImplementation(function (this: HTMLImageElement) {
      return this.src.includes('louvre');
    });
    useTimeZone('Europe/Rome');
    render(visit, { container, hydrate: true });

    expect(front().getAttribute('src')).toContain('uffizi');
    expect(loadingOf(document)).toEqual(ALL('lazy'));
    fireEvent(front(), new Event('load'));
    expect(loadingOf(document)).toEqual(ALL('eager'));
    container.remove();
  });

  it('SITE-IMAGES-1 · à Rome, l’aperçu est celui des Offices', () => {
    renderVisite();
    const louvre = previewIn(document);
    cleanup();
    useTimeZone('Europe/Rome');
    renderVisite();

    expect(previewIn(document)).toMatch(/^data:image\/avif;base64,/);
    expect(previewIn(document)).not.toBe(louvre);
  });
});
