import { MathUtils } from 'three';

export interface Pose {
  x: number;
  y: number;
  z: number;
  turn: number;
  shift: readonly [number, number];
  reach: number;
}

export type Step = Omit<Pose, 'reach'> & { lift: number };

export const EYE = 1.75;
const GAZE = 0.17;

const nearness = (z: number, pose: Pose) =>
  1 - MathUtils.smootherstep(Math.abs(z - pose.z), 0, pose.reach);

export const walk = (poses: readonly Pose[], progress: number): Step | undefined => {
  const index = MathUtils.clamp(Math.floor(progress), 0, poses.length - 1);
  const from = poses[index];
  const to = poses[index + 1];
  if (!from || !to) return from && { ...from, lift: 0 };
  const z = MathUtils.lerp(from.z, to.z, MathUtils.smootherstep(progress - index, 0, 1));
  const [leaving, arriving] = [nearness(z, from), nearness(z, to)];
  const blend = (before: number, after: number, between = 0) =>
    between + (before - between) * leaving + (after - between) * arriving;
  return {
    x: blend(from.x, to.x),
    y: blend(from.y, to.y, EYE),
    z,
    turn: blend(from.turn, to.turn),
    lift: blend(0, 0, GAZE),
    shift: [blend(from.shift[0], to.shift[0]), blend(from.shift[1], to.shift[1])],
  };
};
