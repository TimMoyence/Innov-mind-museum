import { type AnimationClip, AnimationMixer, LoopPingPong, MathUtils, type Object3D } from 'three';

const PACE = 0.84;
const PAUSE = 6;
const PRIVACY = 7;
const AISLE = 1.2;
const ARRIVED = 0.12;

const nextStep = (x: number, goal: number, home: number, crowded: boolean) => {
  const stays = crowded && goal * x < 0;
  const away = (stays ? home : goal) - x;
  const arrived = Math.abs(away) < ARRIVED || (stays && Math.abs(x) > AISLE);
  return { stays, arrived, way: Math.sign(arrived ? x : away) };
};

export const createWalker = (
  { position, rotation }: Object3D,
  body: Object3D,
  [idle, stride]: readonly [AnimationClip, AnimationClip],
  range: readonly [number, number],
) => {
  const mixer = new AnimationMixer(body);
  const standing = mixer.clipAction(idle).setLoop(LoopPingPong, Infinity).play();
  const walking = mixer.clipAction(stride).play();
  const [low, high] = [Math.min(...range), Math.max(...range)];
  let goal = position.x > (low + high) / 2 ? low : high;
  let waited = 0;
  let effort = 0;

  return (seconds: number, eye: { z: number }) => {
    const crowded = Math.abs(eye.z - position.z) < PRIVACY;
    const home = position.x < 0 ? low : high;
    const { stays, arrived, way } = nextStep(position.x, goal, home, crowded);
    const heading = way * (Math.PI / 2);
    rotation.y = MathUtils.damp(rotation.y, heading, 2.6, seconds);
    const facing = Math.max(0, Math.cos(rotation.y - heading));
    effort = MathUtils.damp(effort, arrived ? 0 : facing, 5, seconds);
    if (!arrived) position.x += way * PACE * effort * facing * seconds;
    waited = arrived ? waited + seconds : 0;
    if (waited > PAUSE && !stays) goal = goal === low ? high : low;
    walking.setEffectiveWeight(effort);
    standing.setEffectiveWeight(1 - effort);
    mixer.update(seconds);
  };
};
