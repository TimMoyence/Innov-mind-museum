import {
  Box2,
  ImageBitmapLoader,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  Vector2,
  type WebGLRenderer,
} from 'three';

const loader = new ImageBitmapLoader();
loader.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const flipping = new ImageBitmapLoader();
flipping.setOptions({
  premultiplyAlpha: 'none',
  colorSpaceConversion: 'none',
  imageOrientation: 'flipY',
});

interface PhotoOptions {
  colour?: boolean;
  metres?: number;
  flipped?: boolean;
  fine?: boolean;
}

const HEAVY_PIXELS = 1_500_000;
const BAND_ROWS = 128;

const SLICE_MS = 6;
let resumed = 0;

export const breathe = async () => {
  if (performance.now() - resumed < SLICE_MS) return;
  await new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve(undefined);
    };
    port2.postMessage(null);
  });
  resumed = performance.now();
};

export const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

const reserve = (renderer: WebGLRenderer, texture: Texture, { width, height }: ImageBitmap) => {
  texture.dispose();
  texture.image = { width, height };
  texture.source.dataReady = false;
  texture.needsUpdate = true;
  renderer.initTexture(texture);
};

const sendByBands = async (renderer: WebGLRenderer, texture: Texture, image: ImageBitmap) => {
  const sent = new Texture(image);
  const staged = new Texture();
  staged.colorSpace = texture.colorSpace;
  staged.flipY = false;
  staged.generateMipmaps = false;
  reserve(renderer, staged, image);
  for (let row = 0; row < image.height; row += BAND_ROWS) {
    const from = new Vector2(0, row);
    const to = new Vector2(image.width, Math.min(row + BAND_ROWS, image.height));
    renderer.copyTextureToTexture(sent, staged, new Box2(from, to), from);
    await nextFrame();
  }
  reserve(renderer, texture, image);
  renderer.copyTextureToTexture(staged, texture);
  staged.dispose();
  image.close();
};

interface StreamOptions {
  fine?: boolean;
  signal?: AbortSignal;
}

export const createStream = ({ fine: finest = false, signal }: StreamOptions = {}) => {
  const sketches: Promise<unknown>[] = [];
  const details: (() => Promise<void>)[] = [];
  const finishes: (() => Promise<void>)[] = [];
  let renderer: WebGLRenderer | undefined;

  const paint = async (texture: Texture, source: string, flipped: boolean) => {
    if (signal?.aborted) return;
    const image = await (flipped ? flipping : loader).loadAsync(source);
    if (signal?.aborted) return;
    if (renderer) await nextFrame();
    if (renderer && image.width * image.height > HEAVY_PIXELS) {
      await sendByBands(renderer, texture, image);
      return;
    }
    texture.dispose();
    texture.image = image;
    texture.source.dataReady = true;
    texture.needsUpdate = true;
    renderer?.initTexture(texture);
  };

  const photo = (
    path: string,
    { colour = false, metres = 0, flipped = metres > 0, fine = false }: PhotoOptions = {},
  ): Texture => {
    const texture = new Texture();
    texture.flipY = false;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.anisotropy = 8;
    if (colour) texture.colorSpace = SRGBColorSpace;
    if (metres) texture.repeat.setScalar(1 / metres);
    const sketch = paint(texture, `/images/3d/esquisses/${path}.webp`, flipped);
    sketch.catch(() => undefined);
    sketches.push(sketch);
    details.push(() => paint(texture, `/images/3d/${path}.webp`, flipped));
    if (fine && finest) finishes.push(() => paint(texture, `/images/fins/${path}.webp`, flipped));
    return texture;
  };

  const work = async (queue: (() => Promise<void>)[]) => {
    for (let next = queue.shift(); next && !signal?.aborted; next = queue.shift())
      await next().catch(() => undefined);
  };

  return {
    photo,
    paint,
    sketched: () => Promise.all(sketches),
    refine: async (target: WebGLRenderer) => {
      renderer = target;
      await Promise.all([work(details), work(details), work(details)]);
    },
    polish: () => work(finishes),
    check: () => signal?.throwIfAborted(),
  };
};

export type Stream = ReturnType<typeof createStream>;
