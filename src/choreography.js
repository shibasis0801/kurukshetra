// These numbers travel in the fourth component of the instance pose.
// Each action phase runs from zero through contact to recovery. Gameplay and
// skeleton sampling share these cut points, including on slow frames.
export const actionPose = {
  portrait: 4,
  right: 5,
  left: 6,
  guard: 7,
  recoil: 8,
  dodge: 9,
  carry: 10,
  ready: 11,
  opening: 12,
  power: 16,
  reverse: 20,
  finish: 24,
  run: 28,
  transport: 29,
  fall: 30,
  lifted: 40,
  guardLeft: 41,
  guardRight: 42,
  recoilLeft: 43,
  recoilRight: 44,
  parryLeft: 45,
  parryRight: 46,
  strafeLeft: 47,
  strafeRight: 48,
  retreat: 49,
  evadeLeft: 50,
  evadeRight: 51,
}
export const contact = [0.515, 0.544, 0.485, 0.438]
export const enemyContact = 0.49
export const evadeSeconds = 0.397
export const samplesPerPose = 96
export const lastPose = actionPose.evadeRight
export function strikePose(role, combo, special = false) {
  return (
    role +
    (special
      ? actionPose.power
      : combo === 2
        ? actionPose.finish
        : combo === 1
          ? actionPose.reverse
          : actionPose.opening)
  )
}
