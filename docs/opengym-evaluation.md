# Evaluación de openGym frente a nuestra app

Fecha: 2026-12-04. Repo evaluado: https://github.com/DuarteSantos8/openGym, commit `97f0c9192` (v1.4.6). Las cifras son una foto de ese día: el proyecto cambia a unos 40 commits diarios.

## Qué es

Un tracker de gimnasio que cada usuario aloja en su propio servidor (`docker compose up`), con apps para iPhone y Android que también funcionan solas, sin servidor. Licencia AGPL-3.0 con CLA (los colaboradores ceden derechos al autor). Creado el 2026-07-18.

## Cifras

| | openGym | Nosotros |
|---|---|---|
| Antigüedad | 4,5 meses, 25.400 estrellas, 3.400 forks | 1 año |
| Código de producción (sin tests, traducciones ni datos generados) | ~132.000 líneas | ~57.000 líneas |
| Tests | 1.102 ficheros, ninguno en navegador real | 173 ficheros + 22 specs de Playwright |
| Idiomas | 26 (español completo) | 2 |
| Catálogo de ejercicios | 5.632, con animación | sin contar (vive en la BD) |
| Issues abiertas | 361 | |

## Dónde nos ganan

- **Offline de verdad.** Todo el estado vive en el dispositivo y se sincroniza después. Nosotros solo encolamos las series de la sesión activa (`pendingSetsSync.js`).
- **Progresión.** 10 reglas (lineal, Greyskull, doble, triple, ondulante, densidad, escalera de habilidad, tiempo...). Se calculan siempre desde el historial, sin contadores guardados, y cada objetivo explica por qué es ese número (`frontend/src/lib/progression.js`). Nosotros solo sugerimos doble progresión.
- **Importar desde otras apps**: Strong, Hevy (CSV o API), FitNotes, StrongLifts, Fitbod, JEFIT, Liftosaur, Apple Health. Baja el coste de cambiarse a su app.
- Calculadora de discos por gimnasio, calentamientos automáticos, deloads, modelo de recuperación por músculo, mapa muscular.
- Apple Watch, Wear OS, Garmin, widgets, Live Activity, Apple Health y Health Connect.
- Coach con IA (con la clave del usuario), servidor MCP para que un asistente lea el historial, y modo entrenador (`docs/TRAINERS.md`).
- **Una sola interfaz**: React empaquetado con Capacitor para web, iOS y Android. Nosotros pagamos cada pantalla dos veces por la paridad web/native.

## Dónde son débiles

- **Almacenamiento**: cada usuario es un único JSON en disco que se sube entero (gzip) en cada sincronización. Solo admite una réplica del servidor (lo dice `docs/SELF_HOSTING_KUBERNETES.md`). Vale para alojarlo uno mismo, no para un servicio multiusuario.
- **Conflictos entre dispositivos**: los resuelve `frontend/src/lib/sync-merge.js`, 1.290 líneas de reglas campo a campo. Gana el último cambio según el reloj de cada dispositivo (`Date.now()` en `stampEntry`), y los comentarios documentan bugs encontrados uno a uno (un entreno perdido, un perfil borrado que volvía).
- Ficheros enormes (`sheets.jsx` 4.964 líneas, `server.js` 3.844, `Workout.jsx` 3.056) y sin linter.
- 45 tests leen `index.css` con expresiones regulares: comprueban el texto del CSS, no lo que se ve. Nosotros medimos cajas renderizadas (`e2e/touchTargets.spec.js`).
- Dependen de una persona: 2.486 commits de un solo autor, ~41 commits/día en el último mes, 213 de los últimos 300 commits con trailer de IA.

## Dónde ganamos

- Postgres con RLS, migraciones que el CI compara con `schema.sql`, reglas de récords comprobadas igual en SQL y en JS, y comprobación de permisos de funciones.
- Unidad de peso por ejercicio y gimnasio. Ellos aún la tienen pedida en [#1708](https://github.com/DuarteSantos8/openGym/issues/1708).
- Llevar a la rutina los cambios hechos durante el entreno: ellos lo tienen abierto en [#1705](https://github.com/DuarteSantos8/openGym/issues/1705), nosotros ya lo hacemos con las superseries ([#239](https://github.com/serlox-hub/gym-routine-page/pull/239)).

## Qué se puede reutilizar

- **Código: nada.** AGPL-3.0 obliga a publicar con la misma licencia cualquier código que lo incorpore. Las animaciones tienen licencia de un tercero (Gym visual) y tampoco se pueden usar.
- **Ideas: sí.** Las de más retorno: importar desde Strong y Hevy, y una progresión derivada del historial que explique cada objetivo.

## Consecuencia para la roadmap

`docs/ROADMAP.md` apuesta por «periodización inteligente» y modo entrenador como diferenciadores de un plan Pro de pago. openGym ya ofrece ambos gratis, en la App Store y en español. Ese diferenciador no se sostiene: hay que buscar otro o asumir que el plan de pago compite contra una alternativa gratuita.

## ¿Usar openGym en vez de la nuestra?

Pregunta del dueño del repo. Respuesta: como usuario, probablemente sí, porque hoy es mejor en casi todo lo que se nota al entrenar. Dejar de construir la nuestra depende de para qué se hace: si es para venderla, lo que importa es que existe gratis; si es para aprender o tenerla a su gusto, nada de esto obliga a parar.

Recomendación: usarla dos semanas en paralelo, sin migrar nada.

Si se migra:

- **Historial**: nuestra app exporta rutinas pero no sesiones. openGym importa un CSV con una fila por serie (`workout name,exercise,date,weight kg,reps`, más columnas opcionales de RIR, RPE, distancia, duración, tipo de serie y notas; formato en su `docs/DATA_IMPORTS.md`, sección «Your own CSV»). Un script desde Supabase basta. Se pierden las superseries, el gimnasio de cada sesión y los vídeos.
- **Sincronización**: la app sola guarda todo en el móvil. Sincronizar entre dispositivos exige su servidor con HTTPS en un dominio, porque las passkeys lo requieren.
