import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import type { MuseumId } from '@/content/artworks';

import type { Scene } from './scene';

const STILL = '(prefers-reduced-motion: reduce)';
const LEFT = 'musaium.arret';
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

const watchMotion = (notify: () => void) => {
  const query = window.matchMedia(STILL);
  query.addEventListener('change', notify);
  return () => {
    query.removeEventListener('change', notify);
  };
};

const canRender3d = (): boolean => {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !SOFTWARE.test(renderer);
};

interface Standing {
  section: HTMLElement;
  top: number;
  isStop: boolean;
}

const standingIn = (visit: HTMLElement): Standing | null => {
  const sections = [...visit.querySelectorAll<HTMLElement>('[data-etape]')];
  const index = sections.findLastIndex(
    (one) => one.getBoundingClientRect().top <= window.innerHeight / 2,
  );
  const section = sections[index];
  if (!section || index === 0) return null;
  const { top } = section.getBoundingClientRect();
  return { section, top, isStop: index < sections.length - 1 };
};

const leftAt = (): string | undefined => (history.state as { arret?: string } | null)?.arret;

const leftByDocument = (): string | undefined => {
  if (typeof window === 'undefined') return undefined;
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (!entry || entry.type === 'navigate') return undefined;
  try {
    return sessionStorage.getItem(LEFT + new URL(entry.name).pathname) ?? undefined;
  } catch {
    return undefined;
  }
};

let reloadedAt = leftByDocument();

const arrivalIn = (visit: HTMLElement): Standing | null => {
  const left = leftAt() ?? reloadedAt;
  reloadedAt = undefined;
  if (left === '') return null;
  const id = left ?? location.hash.slice(1);
  const section = [...visit.querySelectorAll<HTMLElement>('[id]')].find((one) => one.id === id);
  return section ? { section, top: 0, isStop: true } : standingIn(visit);
};

const standAgain = ({ section, top, isStop }: Standing) => {
  if (isStop) {
    section.scrollIntoView({ behavior: 'instant' });
    return;
  }
  const moved = section.getBoundingClientRect().top - top;
  if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
};

export const useScene = (root: RefObject<HTMLElement | null>, museum: MuseumId | undefined) => {
  const still = useSyncExternalStore(
    watchMotion,
    () => window.matchMedia(STILL).matches,
    () => true,
  );
  const [scene, setScene] = useState<Scene | null>(null);
  const [walking, setWalking] = useState(false);
  const standing = useRef<Standing | null>(null);
  const arrived = useRef(false);

  useLayoutEffect(() => {
    if (standing.current) standAgain(standing.current);
    standing.current = null;
  }, [walking]);

  useEffect(() => {
    const element = root.current;
    if (still || !element || !museum || !canRender3d()) return;
    let current: Scene | undefined;
    const leaving = new AbortController();
    let replaced = false;
    const pace = (next: boolean) => {
      standing.current = next && !arrived.current ? arrivalIn(element) : standingIn(element);
      arrived.current ||= next;
      setWalking(next);
    };
    const remember = () => {
      const arret = standingIn(element)?.section.id ?? '';
      history.replaceState({ ...(history.state as object | null), arret }, '');
      try {
        sessionStorage.setItem(LEFT + location.pathname, arret);
      } catch {
        return;
      }
    };
    window.addEventListener('pagehide', remember);
    document.addEventListener('click', remember, { capture: true });
    const stop = () => {
      if (replaced) return;
      leaving.abort();
      current?.dispose();
      current = undefined;
      setScene(null);
      pace(false);
    };
    const start = async () => {
      const { createScene } = await import('./scene');
      leaving.signal.throwIfAborted();
      const created = await createScene({ root: element, museum, leaving, onLost: stop });
      if (leaving.signal.aborted) {
        created.dispose();
        return;
      }
      current = created;
      setScene(created);
    };
    const timer = setTimeout(() => {
      pace(true);
      start().catch(stop);
    });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', remember);
      document.removeEventListener('click', remember, { capture: true });
      stop();
      replaced = true;
    };
  }, [root, still, museum]);

  return { scene, walking };
};
