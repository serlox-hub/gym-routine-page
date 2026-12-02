import { describe, it, expect } from 'vitest'
import {
  getSessionSupersetChange,
  mapSupersetChangeToRoutine,
  buildRoutineSupersetSync,
} from './sessionSupersetSync.js'

// Session row: id, order, group, routine row (null = added only today), warm-up.
const se = (id, sortOrder, group = null, routineId = id * 10, isWarmup = false) => ({
  id, sort_order: sortOrder, superset_group: group, routine_exercise_id: routineId, is_extra: routineId == null, isWarmup,
})
// Routine row as read from the DB.
const re = (id, sortOrder, group = null, isWarmup = false) => ({ id, sort_order: sortOrder, superset_group: group, is_warmup: isWarmup })
const order = (...entries) => entries.map(entry => (Array.isArray(entry) ? { id: entry[0], supersetGroup: entry[1] } : { id: entry }))

describe('getSessionSupersetChange', () => {
  const session = [se(1, 1), se(2, 2, 1), se(3, 3, 1), se(4, 4)]

  it('crear un superset: la tirada nueva', () => {
    expect(getSessionSupersetChange(session, order(2, 3, [1, 2], [4, 2]))).toEqual({ runs: [[1, 4]], leavers: [] })
  })

  it('reordenar dentro de un superset: la tirada en su orden nuevo', () => {
    expect(getSessionSupersetChange(session, order(1, 3, 2, 4))).toEqual({ runs: [[3, 2]], leavers: [] })
  })

  it('sacar a un miembro: el que sale y lo que queda de la tirada', () => {
    expect(getSessionSupersetChange(session, order(1, 3, [2, null], 4))).toEqual({ runs: [[3]], leavers: [2] })
  })

  it('unirse a un superset: la tirada con el nuevo miembro', () => {
    expect(getSessionSupersetChange(session, order(2, 3, [4, 1], 1))).toEqual({ runs: [[2, 3, 4]], leavers: [] })
  })

  it('mover unidades enteras no cambia ningún superset', () => {
    expect(getSessionSupersetChange(session, order(2, 3, 1, 4))).toBeNull()
    expect(getSessionSupersetChange(session, order(4, 2, 3, 1))).toBeNull()
  })

  it('un orden que no cuadra con la sesión, o sin datos, no es un cambio', () => {
    expect(getSessionSupersetChange(session, order(1, 2))).toBeNull()
    expect(getSessionSupersetChange(null, order(1))).toBeNull()
    expect(getSessionSupersetChange(session, null)).toBeNull()
  })

  it('mira cada bloque por separado', () => {
    const blocks = [se(1, 1, 1, 10, true), se(2, 2, null, 20, true), se(3, 3, 1), se(4, 4, 1)]
    expect(getSessionSupersetChange(blocks, order(1, 2, 4, 3))).toEqual({ runs: [[4, 3]], leavers: [] })
  })
})

describe('mapSupersetChangeToRoutine', () => {
  it('traduce ids de sesión a ids de rutina', () => {
    const rows = [se(1, 1), se(2, 2), se(3, 3)]
    expect(mapSupersetChangeToRoutine({ runs: [[1, 2]], leavers: [3] }, rows)).toEqual({ runs: [[10, 20]], leavers: [30] })
  })

  it('todo o nada: un ejercicio sin fila de rutina anula el cambio', () => {
    const rows = [se(1, 1), se(2, 2, null, null)]
    expect(mapSupersetChangeToRoutine({ runs: [[1, 2]], leavers: [] }, rows)).toBeNull()
    expect(mapSupersetChangeToRoutine({ runs: [[1, 99]], leavers: [] }, rows)).toBeNull()
  })

  it('dos filas de sesión en la misma fila de rutina no se pueden trasladar', () => {
    const rows = [se(1, 1, null, 10), se(2, 2, null, 10)]
    expect(mapSupersetChangeToRoutine({ runs: [[1, 2]], leavers: [] }, rows)).toBeNull()
  })

  it('sin cambio no hay nada', () => {
    expect(mapSupersetChangeToRoutine(null, [])).toBeNull()
  })
})

describe('buildRoutineSupersetSync', () => {
  it('crear: el segundo se coloca detrás del primero con un grupo nuevo', () => {
    const day = [re(10, 1), re(20, 2, 1), re(30, 3, 1), re(40, 4)]
    expect(buildRoutineSupersetSync(day, { runs: [[10, 40]], leavers: [] }))
      .toEqual(order([10, 2], [40, 2], 20, 30))
  })

  it('el grupo nuevo no choca con ninguno del día, calentamiento incluido', () => {
    const day = [re(5, 1, 3, true), re(10, 2), re(20, 3)]
    expect(buildRoutineSupersetSync(day, { runs: [[10, 20]], leavers: [] }))
      .toEqual(order(5, [10, 4], [20, 4]))
  })

  it('reordenar dentro: conserva el grupo y el sitio', () => {
    const day = [re(10, 1), re(20, 2, 1), re(30, 3, 1), re(40, 4)]
    expect(buildRoutineSupersetSync(day, { runs: [[30, 20]], leavers: [] }))
      .toEqual(order(10, 30, 20, 40))
  })

  it('los miembros que la sesión no tiene se quedan en su superset', () => {
    const day = [re(10, 1, 1), re(20, 2, 1), re(30, 3, 1)]
    expect(buildRoutineSupersetSync(day, { runs: [[30, 10]], leavers: [] }))
      .toEqual(order(30, 10, 20))
  })

  it('salir: deja el grupo y va justo detrás de la tirada', () => {
    const day = [re(10, 1, 1), re(20, 2, 1), re(30, 3, 1), re(40, 4)]
    expect(buildRoutineSupersetSync(day, { runs: [[20, 30]], leavers: [10] }))
      .toEqual(order(20, 30, [10, null], 40))
  })

  it('cambiar de superset: se une a la del destino, que conserva su letra y su sitio', () => {
    // A: 10+20 · B: 30+40. 20 se va a B, entre 30 y 40.
    const day = [re(10, 1, 1), re(20, 2, 1), re(30, 3, 2), re(40, 4, 2)]
    expect(buildRoutineSupersetSync(day, { runs: [[10], [30, 20, 40]], leavers: [] }))
      .toEqual(order(10, 30, [20, 2], 40))
  })

  it('un superset nuevo nunca parte otro en dos', () => {
    // 20 sale de C (10+20+30) y forma uno nuevo con 40: no puede quedarse entre 10 y 30.
    const day = [re(10, 1, 3), re(20, 2, 3), re(30, 3, 3), re(40, 4)]
    const result = buildRoutineSupersetSync(day, { runs: [[10, 30], [20, 40]], leavers: [] })
    expect(result).toEqual(order(10, 30, [20, 4], [40, 4]))
  })

  it('el calentamiento se queda delante y sin tocar', () => {
    const day = [re(1, 1, null, true), re(2, 2, null, true), re(10, 3), re(20, 4)]
    expect(buildRoutineSupersetSync(day, { runs: [[20, 10]], leavers: [] }))
      .toEqual(order(1, 2, [20, 1], [10, 1]))
  })

  it('null si un ejercicio ya no está en el día, o una tirada cruza bloques', () => {
    const day = [re(1, 1, null, true), re(10, 2), re(20, 3)]
    expect(buildRoutineSupersetSync(day, { runs: [[10, 99]], leavers: [] })).toBeNull()
    expect(buildRoutineSupersetSync(day, { runs: [[1, 10]], leavers: [] })).toBeNull()
    expect(buildRoutineSupersetSync(null, { runs: [], leavers: [] })).toBeNull()
    expect(buildRoutineSupersetSync(day, null)).toBeNull()
  })
})
