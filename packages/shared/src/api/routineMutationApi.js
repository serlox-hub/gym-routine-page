import { getClient } from './_client.js'
import { placeInSupersetForBlocks } from '../lib/routineDayLayout.js'
import { buildRoutineSupersetSync } from '../lib/sessionSupersetSync.js'

// ============================================
// MUTATIONS
// ============================================

export async function createRoutine({ userId, routine }) {
  const { data, error } = await getClient()
    .from('routines')
    .insert({
      name: routine.name,
      description: routine.description || null,
      user_id: userId,
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function createRoutineDay({ routineId, day }) {
  const { data, error } = await getClient()
    .from('routine_days')
    .insert({
      routine_id: routineId,
      name: day.name,
      estimated_duration_min: day.estimated_duration_min || null,
      sort_order: day.sort_order,
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateRoutine({ routineId, data }) {
  const { data: updated, error } = await getClient()
    .from('routines')
    .update(data)
    .eq('id', routineId)
    .select()
    .single()

  if (error) throw error
  return updated
}

export async function deleteRoutine(routineId) {
  const { error } = await getClient()
    .from('routines')
    .delete()
    .eq('id', routineId)

  if (error) throw error
}

export async function deleteRoutines(routineIds) {
  const { error } = await getClient()
    .from('routines')
    .delete()
    .in('id', routineIds)

  if (error) throw error
}

export async function setFavoriteRoutine({ routineId, isFavorite }) {
  if (isFavorite) {
    const { error: clearError } = await getClient()
      .from('routines')
      .update({ is_favorite: false })
      .neq('id', routineId)

    if (clearError) throw clearError
  }

  const { error } = await getClient()
    .from('routines')
    .update({ is_favorite: isFavorite })
    .eq('id', routineId)

  if (error) throw error
}

export async function updateRoutineDay({ dayId, data }) {
  const { error } = await getClient()
    .from('routine_days')
    .update(data)
    .eq('id', dayId)

  if (error) throw error
}

export async function deleteRoutineDay(dayId) {
  const { error } = await getClient()
    .from('routine_days')
    .delete()
    .eq('id', dayId)

  if (error) throw error
}

export async function reorderRoutineDays(days) {
  const dayOrders = days.map((day, index) => ({
    id: day.id,
    sort_order: index + 1
  }))

  const { error } = await getClient().rpc('reorder_routine_days', {
    day_orders: dayOrders
  })

  if (error) throw error
}

export async function deleteRoutineExercise(exerciseId) {
  const { error } = await getClient()
    .from('routine_exercises')
    .delete()
    .eq('id', exerciseId)

  if (error) throw error
}

export async function updateRoutineExercise({ exerciseId, data }) {
  const { error } = await getClient()
    .from('routine_exercises')
    .update(data)
    .eq('id', exerciseId)

  if (error) throw error
}

/**
 * Reorders the WHOLE day (warm-up first) in one atomic write, and changes the superset membership
 * of the items that carry it. Together with `setRoutineExerciseSupersetGroup`, it is the only path
 * that writes `superset_group` from the list: so the row is always placed next to its run in the
 * same write.
 *
 * `superset_group` is sent ONLY when the item has the `supersetGroup` key (camelCase on purpose:
 * it is a shape only `lib/exerciseOrder.js` builds). A cached DB row carries snake_case
 * `superset_group`; forwarding it as is cannot rewrite the day's membership.
 *
 * @param {Array<{ id: number, supersetGroup?: number|null }>} items
 */
export async function reorderRoutineExercises(items) {
  const exerciseOrders = items.map((item, index) => ({
    id: item.id,
    sort_order: index + 1,
    ...('supersetGroup' in item ? { superset_group: item.supersetGroup } : null),
  }))

  const { error } = await getClient().rpc('reorder_routine_exercises', {
    exercise_orders: exerciseOrders
  })

  if (error) throw error
}

/**
 * Joins a routine exercise to a superset or takes it out (`supersetGroup: null`), PLACING it next
 * to its run in the same write (`placeInSupersetForBlocks` + `reorderRoutineExercises`). Without an
 * explicit position: joining goes after the last member, leaving goes right after the old run.
 *
 * @returns {Promise<Array|null>} What was written, or null if there was nothing to write
 */
export async function setRoutineExerciseSupersetGroup({ dayId, routineExerciseId, supersetGroup, targetIndex, firstMemberId }) {
  const { data, error } = await getClient()
    .from('routine_exercises')
    .select('id, sort_order, superset_group, is_warmup')
    .eq('routine_day_id', dayId)
    .order('sort_order')

  if (error) throw error

  const items = placeInSupersetForBlocks(data || [], { exerciseId: routineExerciseId, supersetGroup, targetIndex, firstMemberId })
  if (!items) return null

  await reorderRoutineExercises(items)
  return items
}

/**
 * Carries a superset change made during a workout over to the routine day (`buildRoutineSupersetSync`),
 * in one `reorderRoutineExercises` write. The day is read from the DB, not from a cache: the
 * routine may have changed since the session started.
 *
 * @param {{ runs: number[][], leavers: number[] }} routineChange - Routine exercise ids (`mapSupersetChangeToRoutine`)
 * @returns {Promise<{ dayId: number }>}
 * @throws if an exercise of the change is no longer in the routine day
 */
export async function applySessionSupersetChange(routineChange) {
  const firstId = routineChange?.runs?.[0]?.[0] ?? routineChange?.leavers?.[0]
  if (firstId == null) throw new Error('Empty superset change')

  const { data: anchor, error: anchorError } = await getClient()
    .from('routine_exercises')
    .select('routine_day_id')
    .eq('id', firstId)
    .single()
  if (anchorError) throw anchorError

  const dayId = anchor.routine_day_id
  const { data, error } = await getClient()
    .from('routine_exercises')
    .select('id, sort_order, superset_group, is_warmup')
    .eq('routine_day_id', dayId)
    .order('sort_order')
  if (error) throw error

  const items = buildRoutineSupersetSync(data || [], routineChange)
  if (!items) throw new Error('The superset change does not fit the routine day')

  await reorderRoutineExercises(items)
  return { dayId }
}

export async function addExerciseToDay({ dayId, exerciseId, series, target_field, reps, level, rir, rest_seconds, notes, esCalentamiento = false, superset_group }) {
  // Obtener el maximo orden de ejercicios en el día
  const { data: maxOrderExercises } = await getClient()
    .from('routine_exercises')
    .select('sort_order')
    .eq('routine_day_id', dayId)
    .order('sort_order', { ascending: false })
    .limit(1)

  const nextExerciseOrder = (maxOrderExercises?.[0]?.sort_order || 0) + 1

  const { data: newExercise, error: exerciseError } = await getClient()
    .from('routine_exercises')
    .insert({
      routine_day_id: dayId,
      is_warmup: esCalentamiento,
      exercise_id: exerciseId,
      // Sin defaults: series/reps son NOT NULL y los valida el formulario
      // (validateExerciseConfigForm). Un valor ausente debe reventar aquí, no
      // convertirse en "3 series de 8-12" en un ejercicio de cardio.
      series,
      target_field: target_field ?? null,
      reps,
      level: level ?? null,
      rir: rir ?? null,
      rest_seconds: rest_seconds ?? null,
      sort_order: nextExerciseOrder,
      notes: notes || null,
      superset_group: superset_group ?? null,
    })
    .select()
    .single()

  if (exerciseError) throw exerciseError
  return newExercise
}

export async function duplicateRoutineExercise({ routineExercise }) {
  const dayId = routineExercise.routine_day_id

  const { data: maxOrderExercises } = await getClient()
    .from('routine_exercises')
    .select('sort_order')
    .eq('routine_day_id', dayId)
    .order('sort_order', { ascending: false })
    .limit(1)

  const nextOrder = (maxOrderExercises?.[0]?.sort_order || 0) + 1

  const { data, error } = await getClient()
    .from('routine_exercises')
    .insert({
      routine_day_id: dayId,
      is_warmup: routineExercise.is_warmup || false,
      exercise_id: routineExercise.exercise_id,
      series: routineExercise.series,
      target_field: routineExercise.target_field ?? null,
      reps: routineExercise.reps,
      level: routineExercise.level ?? null,
      rir: routineExercise.rir,
      rest_seconds: routineExercise.rest_seconds,
      notes: routineExercise.notes,
      superset_group: null,
      sort_order: nextOrder,
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function duplicateRoutineDay({ dayId, newName }) {
  // RPC (no dos escrituras client-side): si el insert de ejercicios fallara tras el del día, un
  // client-side de dos pasos dejaría un día "(copia)" vacío y permanente sin avisar al usuario.
  // La función es plpgsql: una excepción revierte también el día ya insertado. Ver migración
  // 059_duplicate_routine_day.sql.
  const { data, error } = await getClient().rpc('duplicate_routine_day', {
    p_day_id: dayId,
    p_new_name: newName,
  })

  if (error) throw error
  return data
}

/**
 * Creates a routine day with its exercises in one transaction, creating the routine first when
 * `routineId` is null. The rows come from `buildRoutineDayFromSession`; the RPC checks them again
 * (migration 067), so a malformed day is rejected rather than stored.
 *
 * @param {object} params
 * @param {number|string|null} [params.routineId] - Existing routine; null to create one
 * @param {string|null} [params.newRoutineName] - Required when `routineId` is null, else null
 * @param {string} params.dayName
 * @param {Array<object>} params.exercises
 * @returns {Promise<{ routineId: number, dayId: number }>}
 */
export async function createRoutineDayWithExercises({ routineId = null, newRoutineName = null, dayName, exercises }) {
  const { data, error } = await getClient().rpc('create_routine_day_with_exercises', {
    p_routine_id: routineId,
    p_new_routine_name: newRoutineName,
    p_day_name: dayName,
    p_exercises: exercises,
  })

  if (error) throw error
  return { routineId: data.routine_id, dayId: data.day_id }
}

export async function moveRoutineExerciseToDay({ routineExercise, targetDayId, esCalentamiento = false }) {
  const { data: maxOrderExercises } = await getClient()
    .from('routine_exercises')
    .select('sort_order')
    .eq('routine_day_id', targetDayId)
    .order('sort_order', { ascending: false })
    .limit(1)

  const nextOrder = (maxOrderExercises?.[0]?.sort_order || 0) + 1

  const { data, error } = await getClient()
    .from('routine_exercises')
    .update({
      routine_day_id: targetDayId,
      is_warmup: esCalentamiento,
      sort_order: nextOrder,
      superset_group: null,
    })
    .eq('id', routineExercise.id)
    .select()
    .single()

  if (error) throw error
  return data
}
