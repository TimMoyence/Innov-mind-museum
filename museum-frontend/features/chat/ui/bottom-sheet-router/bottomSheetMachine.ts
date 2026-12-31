import type { BottomSheetRouteId } from './routes';

export type { BottomSheetRouteId };

export interface PendingRoute {
  route: BottomSheetRouteId;
  params: unknown;
  blocking: boolean;
}

export type BottomSheetState =
  | { kind: 'idle' }
  | { kind: 'opening'; route: BottomSheetRouteId; params: unknown; blocking: boolean }
  | { kind: 'open'; route: BottomSheetRouteId; params: unknown; blocking: boolean }
  | {
      kind: 'closing';
      route: BottomSheetRouteId;
      params: unknown;
      blocking: boolean;
      nextQueued: PendingRoute | null;
    };

export type BottomSheetEvent =
  | { type: 'OPEN'; route: BottomSheetRouteId; params: unknown; blocking: boolean }
  | { type: 'OPEN_DONE' }
  | { type: 'CLOSE' }
  | { type: 'CTA_CLOSE' }
  | { type: 'CLOSE_DONE' };

const routeOf = ({ route, params, blocking }: PendingRoute): PendingRoute => ({
  route,
  params,
  blocking,
});

export function bottomSheetReducer(
  state: BottomSheetState,
  event: BottomSheetEvent,
): BottomSheetState {
  switch (event.type) {
    case 'OPEN':
      if (state.kind === 'idle') return { kind: 'opening', ...routeOf(event) };
      if (state.blocking && !event.blocking) return state;
      return { kind: 'closing', ...routeOf(state), nextQueued: routeOf(event) };

    case 'OPEN_DONE':
      return state.kind === 'opening' ? { kind: 'open', ...routeOf(state) } : state;

    case 'CLOSE':
    case 'CTA_CLOSE':
      if (state.kind !== 'opening' && state.kind !== 'open') return state;
      if (state.blocking && event.type === 'CLOSE') return state;
      return { kind: 'closing', ...routeOf(state), nextQueued: null };

    case 'CLOSE_DONE':
      if (state.kind !== 'closing') return state;
      return state.nextQueued ? { kind: 'opening', ...state.nextQueued } : { kind: 'idle' };
  }
}
