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

const openRoute = (state: BottomSheetState, asked: PendingRoute): BottomSheetState => {
  if (state.kind === 'idle') return { kind: 'opening', ...routeOf(asked) };
  if (state.blocking && !asked.blocking) return state;
  return { kind: 'closing', ...routeOf(state), nextQueued: routeOf(asked) };
};

const closeRoute = (state: BottomSheetState, isFromButton: boolean): BottomSheetState => {
  if (state.kind !== 'opening' && state.kind !== 'open') return state;
  if (state.blocking && !isFromButton) return state;
  return { kind: 'closing', ...routeOf(state), nextQueued: null };
};

export function bottomSheetReducer(
  state: BottomSheetState,
  event: BottomSheetEvent,
): BottomSheetState {
  switch (event.type) {
    case 'OPEN':
      return openRoute(state, event);

    case 'OPEN_DONE':
      return state.kind === 'opening' ? { kind: 'open', ...routeOf(state) } : state;

    case 'CLOSE':
    case 'CTA_CLOSE':
      return closeRoute(state, event.type === 'CTA_CLOSE');

    case 'CLOSE_DONE':
      if (state.kind !== 'closing') return state;
      return state.nextQueued ? { kind: 'opening', ...state.nextQueued } : { kind: 'idle' };
  }
}
