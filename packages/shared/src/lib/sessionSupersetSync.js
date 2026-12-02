// Carrying a superset change made during a workout over to the routine day the session came from.
//
// The session and its routine day are not the same list: the session may have exercises added
// "only today", others removed, others replaced. So the routine does not get the session's order
// as a whole. It gets only what changed in the supersets (`getSessionSupersetChange`): the runs
// whose members or order changed, and the exercises that left a superset. Everything else in the
// routine stays where it is, including where its units sit relative to each other.
import { getBlockUnits, placeInSuperset } from './exerciseOrder.js'
import { applyExerciseOrder } from './routineDayLayout.js'
import { canApplyToRoutine } from './sessionExerciseUtils.js'
import { getNextSupersetId } from './supersetUtils.js'

const isWarmupRow = (row) => Boolean(row.is_warmup ?? row.isWarmup)

/** The superset runs of a list (both blocks), as ordered id arrays tagged with their block. */
function getSupersetRuns(rows) {
  const runs = []
  for (const isWarmup of [true, false]) {
    for (const unit of getBlockUnits(rows.filter(row => isWarmupRow(row) === isWarmup))) {
      if (unit.kind === 'superset') runs.push(unit.ids)
    }
  }
  return runs
}

/**
 * What a reorder of the session changes in its supersets. Moving a whole superset or an
 * individual around changes nothing here: only a run whose members or internal order differ
 * (created, joined, left, reordered inside) or an exercise that is no longer in any run.
 *
 * @param {Array<{ id: number, sort_order: number, superset_group: number|null, isWarmup?: boolean, is_warmup?: boolean }>} rows - The session before
 * @param {Array<{ id: number, supersetGroup?: number|null }>} items - The whole session in its new order (`reorderSessionExercises`)
 * @returns {{ runs: number[][], leavers: number[] }|null} Session ids, or null if no superset changed
 */
export function getSessionSupersetChange(rows, items) {
  if (!rows || !items) return null
  const after = applyExerciseOrder(rows, items)
  if (after === rows) return null

  const beforeRuns = getSupersetRuns(rows)
  const afterRuns = getSupersetRuns(after)
  const beforeKeys = new Set(beforeRuns.map(ids => ids.join(',')))
  const runs = afterRuns.filter(ids => !beforeKeys.has(ids.join(',')))
  const afterMembers = new Set(afterRuns.flat())
  const leavers = beforeRuns.flat().filter(id => !afterMembers.has(id))

  if (runs.length === 0 && leavers.length === 0) return null
  return { runs, leavers }
}

/**
 * The same change in routine exercise ids. All or nothing: if one of the exercises involved has
 * no routine row (added only today, or its routine row was deleted), the routine cannot get the
 * change as the user made it, so it gets none and the question is not asked.
 *
 * @param {{ runs: number[][], leavers: number[] }|null} change - From `getSessionSupersetChange`
 * @param {Array<{ id: number, routine_exercise_id?: number|null, is_extra?: boolean }>} rows - The session
 * @returns {{ runs: number[][], leavers: number[] }|null}
 */
export function mapSupersetChangeToRoutine(change, rows) {
  if (!change || !rows) return null
  const byId = new Map(rows.map(row => [row.id, row]))
  const seen = new Set()
  let valid = true
  const toRoutineId = (id) => {
    const row = byId.get(id)
    if (!canApplyToRoutine(row) || seen.has(row.routine_exercise_id)) {
      valid = false
      return null
    }
    seen.add(row.routine_exercise_id)
    return row.routine_exercise_id
  }

  const mapped = {
    runs: change.runs.map(ids => ids.map(toRoutineId)),
    leavers: change.leavers.map(toRoutineId),
  }
  return valid ? mapped : null
}

/** The group a changed run takes in the routine: the one most of its members already have there. */
function pickRoutineGroup(blockRows, memberIds, claimed) {
  const counts = new Map()
  // In routine order, so a tie goes to the run that comes first.
  for (const row of blockRows) {
    if (!memberIds.has(row.id) || row.superset_group == null || claimed.has(row.superset_group)) continue
    counts.set(row.superset_group, (counts.get(row.superset_group) || 0) + 1)
  }
  let best = null
  for (const [group, count] of counts) {
    if (best == null || count > counts.get(best)) best = group
  }
  return best
}

/** `blockRows` with the run's members taken out and put back together, consecutive, with `group`. */
function placeRun(blockRows, runIds, group, reusedGroup) {
  const memberIds = new Set(runIds)
  // Where the run goes: where the routine already has that superset, or, for a new one, where its
  // first member in routine order is.
  const anchorIndex = blockRows.findIndex(row => memberIds.has(row.id) && (!reusedGroup || row.superset_group === group))
  const rest = blockRows.filter(row => !memberIds.has(row.id))
  let insertAt = blockRows.slice(0, anchorIndex).filter(row => !memberIds.has(row.id)).length
  // Never in the middle of another superset: that would split it into two cards.
  while (
    insertAt > 0 && insertAt < rest.length
    && rest[insertAt].superset_group != null
    && rest[insertAt - 1].superset_group === rest[insertAt].superset_group
    && rest[insertAt].superset_group !== group
  ) insertAt++

  const byId = new Map(blockRows.map(row => [row.id, row]))
  const members = runIds.map(id => ({ ...byId.get(id), superset_group: group }))
  return [...rest.slice(0, insertAt), ...members, ...rest.slice(insertAt)]
    .map((row, index) => ({ ...row, sort_order: index + 1 }))
}

/**
 * The routine day's new order with a session's superset change applied (`mapSupersetChangeToRoutine`).
 *
 * - An exercise that left a superset leaves it in the routine too, placed right after the run it
 *   leaves (`placeInSuperset`, the routine's own rule).
 * - A changed run is put together in the routine in the session's order. It keeps the group most
 *   of its members already have in the routine (so "Superset B" stays B), or takes a new one, and
 *   sits where that superset already was, or where its first member was.
 *
 * @param {Array<{ id: number, sort_order: number, superset_group: number|null, is_warmup: boolean }>} routineRows - The whole day, as read from the DB
 * @param {{ runs: number[][], leavers: number[] }|null} routineChange
 * @returns {Array<{ id: number, supersetGroup?: number|null }>|null} `reorderRoutineExercises`
 *   items for the whole day (warm-up first), or null if the change does not fit the day (an
 *   exercise is no longer in it, or a run would span both blocks)
 */
export function buildRoutineSupersetSync(routineRows, routineChange) {
  if (!routineRows || !routineChange) return null
  const original = new Map(routineRows.map(row => [row.id, row]))
  const involved = [...routineChange.runs.flat(), ...routineChange.leavers]
  if (involved.some(id => !original.has(id))) return null
  if (routineChange.runs.some(ids => ids.length === 0 || ids.some(id => isWarmupRow(original.get(id)) !== isWarmupRow(original.get(ids[0]))))) return null

  const sorted = [...routineRows].sort((a, b) => a.sort_order - b.sort_order)
  const blocks = {
    true: sorted.filter(row => isWarmupRow(row)),
    false: sorted.filter(row => !isWarmupRow(row)),
  }

  for (const id of routineChange.leavers) {
    const key = isWarmupRow(original.get(id))
    const items = placeInSuperset(blocks[key], id, null)
    if (items) blocks[key] = applyExerciseOrder(blocks[key], items)
  }

  const usedGroups = routineRows.map(row => row.superset_group).filter(group => group != null)
  const claimed = new Set()
  for (const runIds of routineChange.runs) {
    const key = isWarmupRow(original.get(runIds[0]))
    const reused = pickRoutineGroup(blocks[key], new Set(runIds), claimed)
    const group = reused ?? getNextSupersetId([...usedGroups, ...claimed])
    claimed.add(group)
    blocks[key] = placeRun(blocks[key], runIds, group, reused != null)
  }

  return [...blocks.true, ...blocks.false].map(row => (
    (row.superset_group ?? null) !== (original.get(row.id).superset_group ?? null)
      ? { id: row.id, supersetGroup: row.superset_group }
      : { id: row.id }
  ))
}
