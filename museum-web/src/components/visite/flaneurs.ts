import { type AnimationClip, AnimationMixer, LoopPingPong, MathUtils, type Object3D } from 'three';

const PACE = 0.84;
const PAUSE = 6;
const PRIVACY = 7;
const AISLE = 1.2;
const ARRIVED = 0.12;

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
    const stays = Math.abs(eye.z - position.z) < PRIVACY && goal * position.x < 0;
    const home = position.x < 0 ? low : high;
    const away = (stays ? home : goal) - position.x;
    const arrived = Math.abs(away) < ARRIVED || (stays && Math.abs(position.x) > AISLE);
    const heading = Math.sign(arrived ? position.x : away) * (Math.PI / 2);
    rotation.y = MathUtils.damp(rotation.y, heading, 2.6, seconds);
    const facing = Math.max(0, Math.cos(rotation.y - heading));
    effort = MathUtils.damp(effort, arrived ? 0 : facing, 5, seconds);
    if (!arrived) position.x += Math.sign(away) * PACE * effort * facing * seconds;
    waited = arrived ? waited + seconds : 0;
    if (waited > PAUSE && !stays) goal = goal === low ? high : low;
    walking.setEffectiveWeight(effort);
    standing.setEffectiveWeight(1 - effort);
    mixer.update(seconds);
  };
};
