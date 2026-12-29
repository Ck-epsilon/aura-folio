// A quiet, manifest-timed idle programme for when nobody is clicking the pet.
// Pauses are measured from the end of the previous clip. Idle deliberately
// keeps only small, low-amplitude gestures: expressive clips belong to actual
// interactions, and sleep/wake stay owned by the local-time state machine.
export const IDLE_GAP_MS = { min: 90_000, max: 180_000 }
export const IDLE_FIDGET_CLIPS = ['shift', 'settle', 'tail-sway']

function clampRandom(random) {
  const value = Number(random())
  if (!Number.isFinite(value)) return 0.5
  return Math.min(1, Math.max(0, value))
}

/** Pick one small fidget and the quiet pause before it. */
export function nextIdleFidget(random = Math.random, previous = '') {
  const choices = IDLE_FIDGET_CLIPS.filter((clip) => clip !== previous)
  const clip = choices[Math.floor(clampRandom(random) * choices.length) % choices.length]
  const span = IDLE_GAP_MS.max - IDLE_GAP_MS.min
  const pauseBefore = Math.round(IDLE_GAP_MS.min + span * clampRandom(random))
  return { clip, pauseBefore }
}

/**
 * Build a deterministic sequence for tests or other callers. PetSprite uses
 * nextIdleFidget one clip at a time, so a running pet never loops a short
 * fixed programme for the rest of its session.
 */
export function createIdlePlan(random = Math.random, count = 1, previous = '') {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('idle plan needs at least one fidget')
  }
  const plan = []
  let last = previous
  for (let index = 0; index < count; index += 1) {
    const fidget = nextIdleFidget(random, last)
    plan.push(fidget)
    last = fidget.clip
  }
  return plan
}

/**
 * Turn relative pauses into one looping clock. The caller supplies durations
 * from manifest.v4.json so this module does not carry a second copy of the
 * source timing tables.
 */
export function buildIdleTimeline(plan, clipDuration) {
  let cursor = 0
  const timeline = plan.map(({ clip, pauseBefore }) => {
    const duration = clipDuration(clip)
    if (!(duration > 0)) throw new Error(`idle clip ${clip} has no manifest timing`)
    cursor += pauseBefore
    const start = cursor
    cursor += duration
    return { clip, start, end: cursor }
  })
  return { timeline, duration: cursor }
}

/**
 * Return either the calm idle frame or a fidget and how far into it we are.
 * The caller sends the fidget's local time to the source manifest frame table.
 */
export function idleMotionAt(elapsed, timeline) {
  const total = timeline.duration
  if (!(total > 0)) return { clip: 'idle', elapsed: Math.max(0, elapsed) }
  const t = Math.max(0, elapsed) % total
  const step = timeline.timeline.find((item) => t >= item.start && t < item.end)
  if (!step) return { clip: 'idle', elapsed: t }
  return { clip: step.clip, elapsed: t - step.start }
}
