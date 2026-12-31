import { ImageBitmapLoader, type Texture, UniformsUtils, type WebGLRenderer } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStream } from '@/components/visite/flux';
import { createMaterials } from '@/components/visite/matieres';
import { buildGloss } from '@/components/visite/sol';

import { stubStream, useBlankPen } from './visite.fixtures';

describe('SITE-VISITE-10 · le décor se précise pendant la visite', () => {
  const asked: string[] = [];
  const sent: Texture[] = [];
  const renderer = {
    initTexture: (texture: Texture) => sent.push(texture),
  } as unknown as WebGLRenderer;

  beforeEach(() => {
    asked.length = 0;
    sent.length = 0;
    vi.spyOn(ImageBitmapLoader.prototype, 'loadAsync').mockImplementation((source) => {
      asked.push(source);
      return source.includes('absente')
        ? Promise.reject(new Error('image'))
        : Promise.resolve({ width: 1, height: 1, close: () => undefined });
    });
  });

  it('SITE-VISITE-10 · l’esquisse suffit à ouvrir la visite, la version fine vient ensuite', async () => {
    const stream = createStream();
    const texture = stream.photo('matieres/brique/couleur');
    await stream.sketched();

    expect(asked).toEqual(['/images/3d/esquisses/matieres/brique/couleur.webp']);
    await stream.refine(renderer);

    expect(asked.at(-1)).toBe('/images/3d/matieres/brique/couleur.webp');
    expect(sent).toEqual([texture]);
  });

  it('SITE-VISITE-10 · une image fine absente laisse les suivantes arriver', async () => {
    const stream = createStream();
    stream.photo('absente').name = 'absente';
    const texture = stream.photo('matieres/paves/couleur');
    await stream.sketched().catch(() => undefined);
    await stream.refine(renderer);

    expect(sent).toEqual([texture]);
  });

  it.each([
    ['grand écran', true, ['/images/fins/matieres/damier/couleur.webp']],
    ['téléphone', false, []],
  ])(
    'SITE-VISITE-10 · %s : la version la plus fine est demandée en dernier : %s',
    async (_name, fine, wanted) => {
      const stream = createStream({ fine });
      const texture = stream.photo('matieres/damier/couleur', { fine: true });
      stream.photo('matieres/marbre/couleur');
      await stream.sketched();
      await stream.refine(renderer);
      asked.length = 0;
      sent.length = 0;
      await stream.polish();

      expect(asked).toEqual(wanted);
      expect(sent).toEqual(wanted.map(() => texture));
    },
  );

  it('SITE-VISITE-10 · quitter la visite arrête les envois', async () => {
    const leaving = new AbortController();
    const stream = createStream({ signal: leaving.signal });
    stream.photo('matieres/paves/couleur');
    await stream.sketched();
    leaving.abort();
    await stream.refine(renderer);

    expect(asked).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it('SITE-VISITE-10 · le reflet du sol suit la même image que le sol', () => {
    useBlankPen();
    const copy = vi.spyOn(UniformsUtils, 'clone');
    const materials = createMaterials({ wall: 0xffffff, trim: 0xffffff }, stubStream());
    const { material } = buildGloss(6, materials);

    expect(copy).toHaveBeenCalled();
    expect(material).toHaveProperty('uniforms.wood.value', materials.parquet.map);
    expect(material).toHaveProperty('uniforms.wet.value', materials.paving.map);
  });
});
