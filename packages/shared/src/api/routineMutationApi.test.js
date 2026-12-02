import { describe, it, expect, vi, beforeEach } from 'vitest'
import { makeQueryMock, makeClientMock } from './_testUtils.js'

vi.mock('./_client.js', () => ({ getClient: vi.fn() }))
import { getClient } from './_client.js'

import {
  createRoutine,
  createRoutineDay,
  updateRoutine,
  deleteRoutine,
  deleteRoutines,
  setFavoriteRoutine,
  updateRoutineDay,
  deleteRoutineDay,
  reorderRoutineDays,
  deleteRoutineExercise,
  updateRoutineExercise,
  reorderRoutineExercises,
  setRoutineExerciseSupersetGroup,
  addExerciseToDay,
  duplicateRoutineExercise,
  duplicateRoutineDay,
  createRoutineDayWithExercises,
  moveRoutineExerciseToDay,
  applySessionSupersetChange,
} from './routineMutationApi.js'

beforeEach(() => {
  vi.clearAllMocks()
})

// ============================================
// createRoutine
// ============================================

describe('createRoutine', () => {
  it('returns created routine on success', async () => {
    const created = { id: 1, name: 'Push Pull Legs', description: null, goal: 'Hipertrofia', user_id: 'u-1' }
    const mock = makeQueryMock({ data: created, error: null })
    getClient.mockReturnValue({ from: () => mock })
    const result = await createRoutine({ userId: 'u-1', routine: { name: 'Push Pull Legs', goal: 'Hipertrofia' } })
    expect(result).toEqual(created)
    expect(result.name).toBe('Push Pull Legs')
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('create routine failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(createRoutine({ userId: 'u-1', routine: { name: 'Test' } })).rejects.toThrow('create routine failed')
  })
})

// ============================================
// createRoutineDay
// ============================================

describe('createRoutineDay', () => {
  it('returns created day on success', async () => {
    const created = { id: 10, routine_id: 1, name: 'Día A', sort_order: 1 }
    const mock = makeQueryMock({ data: created, error: null })
    getClient.mockReturnValue({ from: () => mock })
    const result = await createRoutineDay({ routineId: 1, day: { name: 'Día A', sort_order: 1 } })
    expect(result).toEqual(created)
    expect(result.sort_order).toBe(1)
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('create day failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(createRoutineDay({ routineId: 1, day: { name: 'Día A', sort_order: 1 } })).rejects.toThrow('create day failed')
  })
})

// ============================================
// updateRoutine
// ============================================

describe('updateRoutine', () => {
  it('returns updated routine on success', async () => {
    const updated = { id: 1, name: 'Rutina Actualizada', goal: 'Fuerza' }
    const mock = makeQueryMock({ data: updated, error: null })
    getClient.mockReturnValue({ from: () => mock })
    const result = await updateRoutine({ routineId: 1, data: { name: 'Rutina Actualizada', goal: 'Fuerza' } })
    expect(result).toEqual(updated)
    expect(result.name).toBe('Rutina Actualizada')
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('update routine failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(updateRoutine({ routineId: 1, data: { name: 'X' } })).rejects.toThrow('update routine failed')
  })
})

// ============================================
// deleteRoutine
// ============================================

describe('deleteRoutine', () => {
  it('completes without throwing on success', async () => {
    const mock = makeQueryMock({ data: null, error: null })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutine(1)).resolves.toBeUndefined()
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('delete routine failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutine(1)).rejects.toThrow('delete routine failed')
  })
})

// ============================================
// deleteRoutines
// ============================================

describe('deleteRoutines', () => {
  it('completes without throwing on success', async () => {
    const mock = makeQueryMock({ data: null, error: null })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutines([1, 2, 3])).resolves.toBeUndefined()
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('bulk delete failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutines([1, 2])).rejects.toThrow('bulk delete failed')
  })
})

// ============================================
// setFavoriteRoutine
// ============================================

describe('setFavoriteRoutine', () => {
  it('when isFavorite=true: unsets all others then sets the target', async () => {
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      // First call: unset all (neq), second call: set the target (eq)
      return makeClientMock({ routines: { data: null, error: null } })
    })
    await expect(setFavoriteRoutine({ routineId: 1, isFavorite: true })).resolves.toBeUndefined()
    expect(callCount).toBe(2)
  })

  it('when isFavorite=false: only calls update on the target routine', async () => {
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      return makeClientMock({ routines: { data: null, error: null } })
    })
    await expect(setFavoriteRoutine({ routineId: 1, isFavorite: false })).resolves.toBeUndefined()
    expect(callCount).toBe(1)
  })

  it('throws when clearing favorites fails (isFavorite=true)', async () => {
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        return makeClientMock({ routines: { data: null, error: new Error('clear failed') } })
      }
      return makeClientMock({ routines: { data: null, error: null } })
    })
    await expect(setFavoriteRoutine({ routineId: 1, isFavorite: true })).rejects.toThrow('clear failed')
  })

  it('throws when setting favorite fails', async () => {
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      // isFavorite=false path: single call that fails
      return makeClientMock({ routines: { data: null, error: new Error('set failed') } })
    })
    await expect(setFavoriteRoutine({ routineId: 1, isFavorite: false })).rejects.toThrow('set failed')
  })
})

// ============================================
// updateRoutineDay
// ============================================

describe('updateRoutineDay', () => {
  it('completes without throwing on success', async () => {
    const mock = makeQueryMock({ data: null, error: null })
    getClient.mockReturnValue({ from: () => mock })
    await expect(updateRoutineDay({ dayId: 10, data: { name: 'Día Actualizado' } })).resolves.toBeUndefined()
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('update day failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(updateRoutineDay({ dayId: 10, data: { name: 'X' } })).rejects.toThrow('update day failed')
  })
})

// ============================================
// deleteRoutineDay
// ============================================

describe('deleteRoutineDay', () => {
  it('completes without throwing on success', async () => {
    const mock = makeQueryMock({ data: null, error: null })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutineDay(10)).resolves.toBeUndefined()
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('delete day failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutineDay(10)).rejects.toThrow('delete day failed')
  })
})

// ============================================
// reorderRoutineDays
// ============================================

describe('reorderRoutineDays', () => {
  it('calls rpc with mapped day orders', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    getClient.mockReturnValue(clientMock)
    const days = [{ id: 10 }, { id: 11 }, { id: 12 }]
    await expect(reorderRoutineDays(days)).resolves.toBeUndefined()
    expect(clientMock.rpc).toHaveBeenCalledWith('reorder_routine_days', {
      day_orders: [
        { id: 10, sort_order: 1 },
        { id: 11, sort_order: 2 },
        { id: 12, sort_order: 3 },
      ],
    })
  })

  it('throws when rpc returns error', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: null, error: new Error('rpc failed') }) }
    getClient.mockReturnValue(clientMock)
    await expect(reorderRoutineDays([{ id: 1 }, { id: 2 }])).rejects.toThrow('rpc failed')
  })
})

// ============================================
// deleteRoutineExercise
// ============================================

describe('deleteRoutineExercise', () => {
  it('completes without throwing on success', async () => {
    const mock = makeQueryMock({ data: null, error: null })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutineExercise(40)).resolves.toBeUndefined()
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('delete exercise failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(deleteRoutineExercise(40)).rejects.toThrow('delete exercise failed')
  })
})

// ============================================
// updateRoutineExercise
// ============================================

describe('updateRoutineExercise', () => {
  it('completes without throwing on success', async () => {
    const mock = makeQueryMock({ data: null, error: null })
    getClient.mockReturnValue({ from: () => mock })
    await expect(updateRoutineExercise({ exerciseId: 40, data: { series: 4 } })).resolves.toBeUndefined()
  })

  it('throws when Supabase returns error', async () => {
    const mock = makeQueryMock({ data: null, error: new Error('update exercise failed') })
    getClient.mockReturnValue({ from: () => mock })
    await expect(updateRoutineExercise({ exerciseId: 40, data: { series: 4 } })).rejects.toThrow('update exercise failed')
  })
})

// ============================================
// reorderRoutineExercises
// ============================================

describe('reorderRoutineExercises', () => {
  it('calls rpc with mapped exercise orders', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    getClient.mockReturnValue(clientMock)
    const exercises = [{ id: 40 }, { id: 41 }]
    await expect(reorderRoutineExercises(exercises)).resolves.toBeUndefined()
    expect(clientMock.rpc).toHaveBeenCalledWith('reorder_routine_exercises', {
      exercise_orders: [
        { id: 40, sort_order: 1 },
        { id: 41, sort_order: 2 },
      ],
    })
  })

  // El arrastre para reordenar NO cambia la pertenencia a un superset (issue #88): la RPC solo
  // recibe id y posición, así que ninguna fila puede perder su `superset_group` por reordenarse.
  it('no manda superset_group aunque las filas lo lleven', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    getClient.mockReturnValue(clientMock)
    const exercises = [
      { id: 40, superset_group: 1, sort_order: 3 },
      { id: 41, superset_group: 1, sort_order: 4 },
      { id: 42, superset_group: null, sort_order: 1 },
    ]

    await reorderRoutineExercises(exercises)

    const payload = clientMock.rpc.mock.calls[0][1].exercise_orders
    expect(payload).toEqual([
      { id: 40, sort_order: 1 },
      { id: 41, sort_order: 2 },
      { id: 42, sort_order: 3 },
    ])
    expect(payload.every(row => Object.keys(row).length === 2)).toBe(true)
  })

  // Issue #89: membership travels ONLY on items that carry the camelCase `supersetGroup` key,
  // also when it is null (leaving the superset).
  it('sends superset_group only for items carrying supersetGroup', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    getClient.mockReturnValue(clientMock)

    await reorderRoutineExercises([{ id: 40 }, { id: 41, supersetGroup: 2 }, { id: 42, supersetGroup: null }])

    expect(clientMock.rpc.mock.calls[0][1].exercise_orders).toEqual([
      { id: 40, sort_order: 1 },
      { id: 41, sort_order: 2, superset_group: 2 },
      { id: 42, sort_order: 3, superset_group: null },
    ])
  })

  it('throws when rpc returns error', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: null, error: new Error('rpc failed') }) }
    getClient.mockReturnValue(clientMock)
    await expect(reorderRoutineExercises([{ id: 1 }])).rejects.toThrow('rpc failed')
  })
})

// ============================================
// setRoutineExerciseSupersetGroup (composed)
// ============================================

describe('setRoutineExerciseSupersetGroup', () => {
  // Warm-up: 10. Main: 20 · [21, 22] in group 1 · 23.
  const dayRows = [
    { id: 10, sort_order: 1, superset_group: null, is_warmup: true },
    { id: 20, sort_order: 2, superset_group: null, is_warmup: false },
    { id: 21, sort_order: 3, superset_group: 1, is_warmup: false },
    { id: 22, sort_order: 4, superset_group: 1, is_warmup: false },
    { id: 23, sort_order: 5, superset_group: null, is_warmup: false },
  ]

  function mockDay(response) {
    const query = makeQueryMock(response)
    const clientMock = { from: vi.fn(() => query), rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    getClient.mockReturnValue(clientMock)
    return { query, clientMock }
  }

  it('reads the day and writes order and membership in a single RPC, warm-up first', async () => {
    const { query, clientMock } = mockDay({ data: dayRows, error: null })

    await setRoutineExerciseSupersetGroup({ dayId: 7, routineExerciseId: 21, supersetGroup: null })

    expect(clientMock.from).toHaveBeenCalledWith('routine_exercises')
    expect(query.eq).toHaveBeenCalledWith('routine_day_id', 7)
    expect(clientMock.rpc).toHaveBeenCalledTimes(1)
    // It leaves and lands right after the run it leaves.
    expect(clientMock.rpc).toHaveBeenCalledWith('reorder_routine_exercises', {
      exercise_orders: [
        { id: 10, sort_order: 1 },
        { id: 20, sort_order: 2 },
        { id: 22, sort_order: 3 },
        { id: 21, sort_order: 4, superset_group: null },
        { id: 23, sort_order: 5 },
      ],
    })
  })

  it('passes the explicit position and run to the placement rule', async () => {
    const { clientMock } = mockDay({ data: dayRows, error: null })

    await setRoutineExerciseSupersetGroup({ dayId: 7, routineExerciseId: 23, supersetGroup: 1, targetIndex: 0, firstMemberId: 21 })

    expect(clientMock.rpc.mock.calls[0][1].exercise_orders.map(item => item.id)).toEqual([10, 20, 23, 21, 22])
  })

  it('writes nothing when there is no change', async () => {
    const { clientMock } = mockDay({ data: dayRows, error: null })

    await expect(setRoutineExerciseSupersetGroup({ dayId: 7, routineExerciseId: 20, supersetGroup: null })).resolves.toBeNull()
    expect(clientMock.rpc).not.toHaveBeenCalled()
  })

  it('throws when reading the day fails', async () => {
    const { clientMock } = mockDay({ data: null, error: new Error('read failed') })

    await expect(setRoutineExerciseSupersetGroup({ dayId: 7, routineExerciseId: 21, supersetGroup: null })).rejects.toThrow('read failed')
    expect(clientMock.rpc).not.toHaveBeenCalled()
  })

  it('throws when the rpc fails', async () => {
    const { clientMock } = mockDay({ data: dayRows, error: null })
    clientMock.rpc.mockResolvedValue({ data: null, error: new Error('rpc failed') })

    await expect(setRoutineExerciseSupersetGroup({ dayId: 7, routineExerciseId: 21, supersetGroup: null })).rejects.toThrow('rpc failed')
  })
})

// ============================================
// addExerciseToDay (composed)
// ============================================

describe('addExerciseToDay', () => {
  it('inserts exercise with next sort_order when day has exercises', async () => {
    const newExercise = { id: 50, exercise_id: 'ex-1', sort_order: 3 }
    let callCount = 0

    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        // fetch max sort_order in day
        return makeClientMock({ routine_exercises: { data: [{ sort_order: 2 }], error: null } })
      }
      // insert exercise
      return makeClientMock({ routine_exercises: { data: newExercise, error: null } })
    })

    const result = await addExerciseToDay({ dayId: 10, exerciseId: 'ex-1' })
    expect(result).toEqual(newExercise)
  })

  it('inserts exercise with sort_order 1 when day is empty', async () => {
    const newExercise = { id: 51, exercise_id: 'ex-2', sort_order: 1 }
    let callCount = 0

    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        // fetch max sort_order in day: empty
        return makeClientMock({ routine_exercises: { data: [], error: null } })
      }
      // insert exercise
      return makeClientMock({ routine_exercises: { data: newExercise, error: null } })
    })

    const result = await addExerciseToDay({ dayId: 10, exerciseId: 'ex-2' })
    expect(result).toEqual(newExercise)
    expect(result.sort_order).toBe(1)
  })

  // El campo objetivo y el nivel prescrito viajan a BD o el objetivo vuelve a adivinarse al leer
  // (issue #28). Se comprueba el payload real del insert, no solo que no reviente.
  it('escribe el campo objetivo y el nivel prescrito', async () => {
    let insertMock
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) return makeClientMock({ routine_exercises: { data: [], error: null } })
      const client = makeClientMock({ routine_exercises: { data: { id: 52 }, error: null } })
      const from = client.from
      client.from = (table) => { insertMock = from(table); return insertMock }
      return client
    })

    await addExerciseToDay({
      dayId: 10, exerciseId: 'ex-1', series: 3, target_field: 'time', reps: '20min', level: 8,
    })

    expect(insertMock.insert).toHaveBeenCalledWith(expect.objectContaining({
      target_field: 'time', reps: '20min', level: 8,
    }))
  })

  it('sin campo objetivo ni nivel los manda como null, no undefined', async () => {
    let insertMock
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) return makeClientMock({ routine_exercises: { data: [], error: null } })
      const client = makeClientMock({ routine_exercises: { data: { id: 53 }, error: null } })
      const from = client.from
      client.from = (table) => { insertMock = from(table); return insertMock }
      return client
    })

    await addExerciseToDay({ dayId: 10, exerciseId: 'ex-1', series: 3, reps: '8-12' })

    expect(insertMock.insert).toHaveBeenCalledWith(expect.objectContaining({
      target_field: null, level: null,
    }))
  })

  it('throws when max sort_order fetch fails', async () => {
    getClient.mockImplementation(() =>
      makeClientMock({ routine_exercises: { data: null, error: new Error('permission denied') } })
    )
    await expect(addExerciseToDay({ dayId: 10, exerciseId: 'ex-1' })).rejects.toThrow('permission denied')
  })

  it('throws when exercise insert fails', async () => {
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        return makeClientMock({ routine_exercises: { data: [], error: null } })
      }
      return makeClientMock({ routine_exercises: { data: null, error: new Error('insert failed') } })
    })
    await expect(addExerciseToDay({ dayId: 10, exerciseId: 'ex-1' })).rejects.toThrow('insert failed')
  })
})

// ============================================
// duplicateRoutineExercise (composed)
// ============================================

describe('duplicateRoutineExercise', () => {
  it('inserts a copy with next sort_order', async () => {
    const original = {
      routine_day_id: 20,
      exercise_id: 'ex-1',
      series: 3,
      reps: '8-12',
      rir: 2,
      rest_seconds: 90,
      notes: null,
    }
    const copy = { id: 55, ...original, sort_order: 2, superset_group: null }
    let callCount = 0

    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        // fetch max sort_order
        return makeClientMock({ routine_exercises: { data: [{ sort_order: 1 }], error: null } })
      }
      // insert copy
      return makeClientMock({ routine_exercises: { data: copy, error: null } })
    })

    const result = await duplicateRoutineExercise({ routineExercise: original })
    expect(result).toEqual(copy)
    expect(result.sort_order).toBe(2)
    expect(result.superset_group).toBeNull()
  })

  it('uses sort_order=1 when block is empty', async () => {
    const original = { routine_day_id: 20, exercise_id: 'ex-1', series: 3, reps: '10' }
    const copy = { id: 56, sort_order: 1 }
    let callCount = 0

    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        // fetch max sort_order: empty block
        return makeClientMock({ routine_exercises: { data: [], error: null } })
      }
      return makeClientMock({ routine_exercises: { data: copy, error: null } })
    })

    const result = await duplicateRoutineExercise({ routineExercise: original })
    expect(result.sort_order).toBe(1)
  })

  it('throws when insert fails', async () => {
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        return makeClientMock({ routine_exercises: { data: [], error: null } })
      }
      return makeClientMock({ routine_exercises: { data: null, error: new Error('duplicate failed') } })
    })
    await expect(duplicateRoutineExercise({ routineExercise: { routine_day_id: 20 } })).rejects.toThrow('duplicate failed')
  })
})

// ============================================
// duplicateRoutineDay
// ============================================

describe('duplicateRoutineDay', () => {
  it('calls the duplicate_routine_day RPC with the day id and the pre-localized name', async () => {
    const newDay = { id: 99, routine_id: 1, name: 'Día A (copia)', estimated_duration_min: 45, sort_order: 2 }
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: newDay, error: null }) }
    getClient.mockReturnValue(clientMock)

    const result = await duplicateRoutineDay({ dayId: 10, newName: 'Día A (copia)' })

    expect(result).toEqual(newDay)
    expect(clientMock.rpc).toHaveBeenCalledWith('duplicate_routine_day', {
      p_day_id: 10,
      p_new_name: 'Día A (copia)',
    })
  })

  it('throws when the rpc returns an error', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: null, error: new Error('Acceso denegado al día') }) }
    getClient.mockReturnValue(clientMock)

    await expect(duplicateRoutineDay({ dayId: 10, newName: 'Día A (copia)' })).rejects.toThrow('Acceso denegado al día')
  })
})

// ============================================
// createRoutineDayWithExercises
// ============================================

describe('createRoutineDayWithExercises', () => {
  const exercises = [{ exercise_id: 7, sort_order: 1, series: 3, reps: '8-12', is_warmup: false, superset_group: null }]

  it('calls the RPC with an existing routine and returns the ids', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: { routine_id: 4, day_id: 21 }, error: null }) }
    getClient.mockReturnValue(clientMock)

    const result = await createRoutineDayWithExercises({ routineId: 4, dayName: 'Push', exercises })

    expect(result).toEqual({ routineId: 4, dayId: 21 })
    expect(clientMock.rpc).toHaveBeenCalledWith('create_routine_day_with_exercises', {
      p_routine_id: 4,
      p_new_routine_name: null,
      p_day_name: 'Push',
      p_exercises: exercises,
    })
  })

  it('passes a null routine id and the name when creating a routine', async () => {
    const clientMock = { rpc: vi.fn().mockResolvedValue({ data: { routine_id: 9, day_id: 30 }, error: null }) }
    getClient.mockReturnValue(clientMock)

    const result = await createRoutineDayWithExercises({ newRoutineName: 'Summer', dayName: 'Push', exercises })

    expect(result).toEqual({ routineId: 9, dayId: 30 })
    expect(clientMock.rpc).toHaveBeenCalledWith('create_routine_day_with_exercises', {
      p_routine_id: null,
      p_new_routine_name: 'Summer',
      p_day_name: 'Push',
      p_exercises: exercises,
    })
  })

  it('rethrows the Supabase error unchanged', async () => {
    const error = { message: 'exercise_not_available', code: 'P0002' }
    getClient.mockReturnValue({ rpc: vi.fn().mockResolvedValue({ data: null, error }) })

    await expect(createRoutineDayWithExercises({ routineId: 4, dayName: 'Push', exercises })).rejects.toBe(error)
  })
})

// ============================================
// moveRoutineExerciseToDay (composed)
// ============================================

describe('moveRoutineExerciseToDay', () => {
  it('moves exercise to target day with next sort_order', async () => {
    const moved = { id: 40, routine_day_id: 11, sort_order: 3, is_warmup: false }
    let callCount = 0

    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        // fetch max sort_order in target day
        return makeClientMock({ routine_exercises: { data: [{ sort_order: 2 }], error: null } })
      }
      // update exercise
      return makeClientMock({ routine_exercises: { data: moved, error: null } })
    })

    const result = await moveRoutineExerciseToDay({
      routineExercise: { id: 40 },
      targetDayId: 11,
    })
    expect(result).toEqual(moved)
    expect(result.routine_day_id).toBe(11)
  })

  it('moves exercise with sort_order 1 when target day is empty', async () => {
    const moved = { id: 41, routine_day_id: 12, sort_order: 1, is_warmup: false }
    let callCount = 0

    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        // fetch max sort_order: empty
        return makeClientMock({ routine_exercises: { data: [], error: null } })
      }
      // update exercise
      return makeClientMock({ routine_exercises: { data: moved, error: null } })
    })

    const result = await moveRoutineExerciseToDay({
      routineExercise: { id: 41 },
      targetDayId: 12,
    })
    expect(result).toEqual(moved)
    expect(result.sort_order).toBe(1)
  })

  it('throws when max sort_order fetch fails', async () => {
    getClient.mockImplementation(() =>
      makeClientMock({ routine_exercises: { data: null, error: new Error('db error') } })
    )
    await expect(moveRoutineExerciseToDay({
      routineExercise: { id: 40 },
      targetDayId: 11,
    })).rejects.toThrow('db error')
  })

  it('throws when update exercise fails', async () => {
    let callCount = 0
    getClient.mockImplementation(() => {
      callCount++
      if (callCount === 1) {
        return makeClientMock({ routine_exercises: { data: [], error: null } })
      }
      return makeClientMock({ routine_exercises: { data: null, error: new Error('move failed') } })
    })
    await expect(moveRoutineExerciseToDay({
      routineExercise: { id: 40 },
      targetDayId: 11,
    })).rejects.toThrow('move failed')
  })
})

// ============================================
// applySessionSupersetChange (composed)
// ============================================

describe('applySessionSupersetChange', () => {
  const dayRows = [
    { id: 20, sort_order: 1, superset_group: null, is_warmup: false },
    { id: 21, sort_order: 2, superset_group: null, is_warmup: false },
    { id: 22, sort_order: 3, superset_group: null, is_warmup: false },
  ]

  function mockClient(anchorResponse, dayResponse) {
    const anchorQuery = makeQueryMock(anchorResponse)
    const dayQuery = makeQueryMock(dayResponse)
    const clientMock = {
      from: vi.fn().mockReturnValueOnce(anchorQuery).mockReturnValueOnce(dayQuery),
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    }
    getClient.mockReturnValue(clientMock)
    return { anchorQuery, dayQuery, clientMock }
  }

  it('reads the day of the first exercise and writes the whole day', async () => {
    const { anchorQuery, dayQuery, clientMock } = mockClient({ data: { routine_day_id: 7 }, error: null }, { data: dayRows, error: null })
    const result = await applySessionSupersetChange({ runs: [[20, 22]], leavers: [] })

    expect(result).toEqual({ dayId: 7 })
    expect(anchorQuery.eq).toHaveBeenCalledWith('id', 20)
    expect(dayQuery.eq).toHaveBeenCalledWith('routine_day_id', 7)
    expect(clientMock.rpc).toHaveBeenCalledWith('reorder_routine_exercises', {
      exercise_orders: [
        { id: 20, sort_order: 1, superset_group: 1 },
        { id: 22, sort_order: 2, superset_group: 1 },
        { id: 21, sort_order: 3 },
      ],
    })
  })

  it('uses a leaver to find the day when there is no run', async () => {
    const { anchorQuery } = mockClient({ data: { routine_day_id: 7 }, error: null }, { data: dayRows, error: null })
    await applySessionSupersetChange({ runs: [], leavers: [21] })
    expect(anchorQuery.eq).toHaveBeenCalledWith('id', 21)
  })

  it('throws without writing when an exercise is no longer in the day', async () => {
    const { clientMock } = mockClient({ data: { routine_day_id: 7 }, error: null }, { data: dayRows, error: null })
    await expect(applySessionSupersetChange({ runs: [[20, 99]], leavers: [] })).rejects.toThrow()
    expect(clientMock.rpc).not.toHaveBeenCalled()
  })

  it('throws on a read error or an empty change', async () => {
    mockClient({ data: null, error: new Error('anchor failed') }, { data: dayRows, error: null })
    await expect(applySessionSupersetChange({ runs: [[20, 21]], leavers: [] })).rejects.toThrow('anchor failed')
    await expect(applySessionSupersetChange({ runs: [], leavers: [] })).rejects.toThrow()
  })
})
