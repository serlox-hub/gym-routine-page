# Gym Tracker - Claude Instructions

## Project Overview
Monorepo with web (React + Vite) and mobile (Expo + NativeWind) apps sharing business logic via `@gym/shared`. Bilingual UI (Spanish default, English) with i18n via `i18next` + `react-i18next`. User authentication backed by Supabase.

## Tech Stack
- React 18 (JavaScript, NO TypeScript)
- Vite (web), Expo managed workflow (mobile)
- Supabase (PostgreSQL + JS client + Auth)
- TanStack Query (data fetching) — synced version across apps
- Zustand (local state) — synced version across apps
- Tailwind CSS (web) / NativeWind v4 (mobile)
- React Router DOM (web) / React Navigation (mobile)
- `@dnd-kit/core` + `@dnd-kit/sortable` (web) / `react-native-gesture-handler` + `react-native-reanimated` (mobile) — arrastre para reordenar. Las dos nativas son módulos nativos: tocarlas obliga a reconstruir el dev client. ⚠️ `react-native-reanimated` va clavada en **4.2.2**, no en la 4.2.1 que pide el SDK 55: la 4.2.1 resuelve `react-native-worklets` 0.13, que exige RN ≥0.86 y aquí hay 0.83.2, así que `npm install` muere. `npx expo-doctor` la marca como desajuste de patch (como ya hace con `expo-*` y `react-native`); no la "arregles" sin subir antes React Native
- `@gym/shared` — shared business logic package
- i18next + react-i18next (internationalization)

## Project Structure

```
gym-routine-page/
├── apps/
│   ├── web/src/                # React + Vite
│   │   ├── components/         # UI components (same domain structure as before)
│   │   ├── hooks/              # Thin wrappers over @gym/shared hooks
│   │   ├── lib/                # Web-specific utilities (supabase.js, styles.js, etc.)
│   │   ├── pages/              # Route components
│   │   ├── stores/             # Zustand store instances (thin wrappers)
│   │   └── main.jsx            # App entry point — calls initApi/initStores
│   └── gym-native/src/         # Expo + NativeWind
│       ├── components/
│       ├── hooks/              # Thin wrappers over @gym/shared hooks
│       ├── screens/
│       └── stores/
└── packages/
    └── shared/src/             # @gym/shared
        ├── api/                # Supabase API functions (initApi pattern)
        │   ├── _client.js      # initApi(supabaseClient) + getClient()
        │   ├── exerciseApi.js
        │   ├── routineApi.js
        │   └── workoutApi.js   # barrel re-exporting sub-modules
        ├── hooks/              # Shared React hooks
        │   ├── _stores.js      # initStores() + store accessors
        │   └── useRoutines.js  # etc.
        ├── stores/             # Zustand store factories (+ homeWeekStore, one shared instance)
        │   ├── createAuthStore.js
        │   ├── homeWeekStore.js
        │   └── createWorkoutStore.js
        ├── i18n/               # Internationalization
        │   ├── index.js        # initI18n(), t(), getCurrentLocale()
        │   └── locales/        # es/ and en/ JSON translation files
        ├── lib/                # Pure utility functions
        └── index.js            # Barrel — all public exports
```

## Monorepo Architecture

### @gym/shared barrel import pattern
All shared logic is consumed through the barrel:
```js
import { useRoutines, exportRoutine, QUERY_KEYS } from '@gym/shared'
```

### Injection layer (called at app startup in main.jsx / App.js)
```js
import { initApi, initStores, initNotifications, i18n, initI18n } from '@gym/shared'
import { initReactI18next } from 'react-i18next'

i18n.use(initReactI18next)
initI18n()                                // i18n (auto-inits with 'es', call before render)
initApi(supabaseClient, { gifBaseUrl })   // client before any API call; gifBaseUrl opcional
                                          // (base alternativa de GIFs, ver docs/DECISIONS.md)
initStores({ authStore, workoutStore })   // inject store instances
initNotifications(showToast)              // inject platform-specific toast function
```

### Shared + thin wrapper pattern
Hooks live in `packages/shared`. Per-app thin wrappers re-export them and inject platform-specific callbacks:

```js
// apps/web/src/hooks/useSession.js  (thin wrapper)
import { useRestoreActiveSession as _useRestoreActiveSession } from '@gym/shared'

export function useRestoreActiveSession() {
  return _useRestoreActiveSession({
    onVisibilityChange: (cb) => {
      const handler = () => { if (document.visibilityState === 'visible') cb() }
      document.addEventListener('visibilitychange', handler)
      return () => document.removeEventListener('visibilitychange', handler)
    },
  })
}
```

If a hook needs no platform-specific behavior, the wrapper is just a re-export:
```js
// apps/web/src/hooks/useRoutines.js
export * from '@gym/shared'
```

### Callback injection for platform-specific behavior
Shared hooks accept optional callback props for browser/native differences:
- `onVisibilityChange(cb)` — document visibility (web) vs AppState (RN)
- `onConnectivityChange(cb)` — network status
- `onStartError(message)` — notification on session start failure

### When modifying shared code
1. Edit in `packages/shared/src/`
2. If adding new exports, update `packages/shared/src/index.js` barrel
3. Run `npm run test:shared` for shared logic tests
4. Run `npm run check` to verify both apps still build

## Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Components | `PascalCase.jsx` | `ExerciseCard.jsx` |
| Hooks | `use[Domain].js` | `useRoutines.js` |
| Pages | `PascalCase.jsx` | `RoutineDetail.jsx` |
| Stores | `camelCaseStore.js` | `workoutStore.js` |
| Utils/Lib | `camelCase.js` | `supabase.js` |
| Constants | `SCREAMING_SNAKE_CASE` | `QUERY_KEYS` |

## Code Standards

### Language
- **Code**: English (variables, functions, components, files)
- **UI text**: Via i18n — never hardcode Spanish/English strings in components (see i18n section below)
- **Database columns**: English names, Spanish content as data values

### Component Rules
1. **One component per file** - Always
2. **Export as default** - `export default ComponentName`
3. **Max ~300 lines** - Split if significantly larger
4. **Props destructuring** - At function signature level
5. **Index files** - Every component folder has `index.js` for re-exports

### Hooks Organization
- **One file per domain** - All workout-related hooks in `useWorkout.js`
- **Group by sections** - Use comments to separate queries, mutations, utils
- **Consistent naming** - `useEntity` for queries, `useCreateEntity`/`useUpdateEntity` for mutations

```js
// ============================================
// QUERIES
// ============================================
export function useRoutines() { ... }

// ============================================
// MUTATIONS
// ============================================
export function useCreateRoutine() { ... }
```

### Imports
- Use `@gym/shared` for all shared logic:
```js
// DO:
import { useRoutines, exportRoutine, QUERY_KEYS } from '@gym/shared'

// DO (app-local components):
import { Button, Card, Modal } from '../components/ui'
```

- Use app-local thin wrappers (not @gym/shared directly) when platform callbacks are needed:
```js
// DO:
import { useRestoreActiveSession } from '../hooks/useSession'
// (wrapper injects onVisibilityChange)
```

### State Management
- **Server state**: TanStack Query (in hooks, via @gym/shared)
- **UI state**: React useState
- **Cross-component state**: Zustand stores (instances in apps, factories in @gym/shared)
  - Exception: a store with no platform dependency is one module-level instance in `@gym/shared` (`stores/homeWeekStore.js`, the week Home shows, read by the streak card and the stats row). Memory only, no `persist`: a reload starts on the current week. Components read its offset through `useHomeCycleOffset()`, never raw, because that one applies the 15-minute reset on the first render back (issue #200).
- **Query key IDs must always be `String()`** — web route params are strings, native route params are numbers. To avoid type mismatches between query registration and invalidation, all hooks in `useRoutines.js` normalize IDs with `String()` before using them in query keys. Always follow this pattern.
- **"No lo sé todavía" no es "no"**: el estado de la sesión activa se resuelve preguntando al servidor, así que hasta que responde hay tres estados, no dos. `activeSessionSynced` (workout store, **no persistido**) lo distingue, y los botones de arranque lo tratan como `BUSY`. Sin esa distinción se puede arrancar un entrenamiento encima de otro. Aplica a cualquier decisión que dependa de estado de servidor todavía sin confirmar. Ver `docs/DECISIONS.md` (issue #30).

### Error Handling
- Always handle Supabase errors
- Show user-friendly messages via `t()` (never hardcoded strings)
- Use ErrorMessage component for display

### Styling
- Use Tailwind CSS classes (web) / NativeWind classes (mobile)
- Use style objects from `lib/styles.js` for consistency
- **`className` NO funciona sobre componentes animados (native)**: NativeWind aplica `className` sustituyendo el TIPO del componente por su versión interoperada, y solo tiene registrados los de `react-native`. Un `Animated.ScrollView`/`Animated.View` de Reanimated no está en ese mapa (y Reanimated renderiza el componente interno con el jsx-runtime de React, no con el de NativeWind), así que el `className` llega como prop desconocida y se descarta **sin aviso ni error**: el elemento se queda sin estilo y nada lo caza (`apps/gym-native` no tiene runner). En cualquier `Animated.*`, usar `style`. Ver `RoutineDetailScreen.jsx`.
- **Safe Area (native)**: Todo contenido visible debe respetar el safe area (notch, Dynamic Island, home indicator). Usar `SafeAreaView` de `react-native-safe-area-context` para layouts, o `useSafeAreaInsets()` para elementos con `position: 'absolute'` que necesitan offset manual. Nunca usar valores fijos de `top`/`bottom` sin sumar el inset correspondiente.
- **Contenedor con scroll que contiene inputs (web)**: el padding horizontal va en el propio elemento con `overflow-*-auto`, nunca delegado al padre o al hijo. `overflow-y-auto` recorta también en el eje X, y el ring de foco de `Input`/`Select`/`Textarea` (`focus:ring-1`) es un `box-shadow` que pinta 1px FUERA de la caja: sin padding propio queda cortado a izquierda y derecha. Si no se quiere cambiar la métrica visual, `px-1 -mx-1` en la caja de scroll.
- **Touch targets** (issues #147, #151, #152, #153): a tap control's pressable box is at least 44 tall, and an icon-only one also 44 wide (native `design.minTouchTarget`, web `h-11`/`min-h-11`/`w-11`); the visible chip/pill/icon may stay smaller inside it. An icon-only control is `ui/IconButton` (both apps; `label` is its accessible name, `filled` paints the 32px circle). A real box, not `hitSlop`: on Android nothing outside the parent's bounds gets touches, so a box shrunk back with a negative margin goes on the parent's direct child, inside the parent's padding (see `SetRowMeta`), and in a horizontal `ScrollView` the row itself is 44 tall and each pressable fills it. `e2e/touchTargets.spec.js` measures the rendered boxes at a phone size (`expectTouchTargets(scope)`): a new screen, or a new state of a measured one, gets added there. A `div`/`View` with `onClick`/`onPress` (a header, a row, a calendar day) is a tap control too: the guard finds it by its pointer cursor, so a clickable `div` on web carries `cursor-pointer`. Decoration is not a control: the summary carousel's dots are 8px and not tappable, as on native (the arrows and the swipe move between cards). Not yet true for onboarding (`OnboardingWizard` and the question steps of `NewRoutineFlow`): epic #47 rewrites them. Exception: the native set row (`SetRow` ✓ and «Notas», `EffortPicker`, the `ExerciseCardHeader` chevron) keeps its 34/42 columns and reaches 44 with `hitSlop`, because its columns cannot widen at 360-390px (`docs/DECISIONS.md`, «Anchos (360-390px, #10)»).
- **Charts de recharts (web)**: la altura va en el propio `ResponsiveContainer` como número (`height={180}`), nunca en un div padre con `height="100%"` en el container. Recharts arranca midiendo -1x-1 y avisa por consola en cada montaje (también en el build de producción).
- **Text selection (web, touch screens)** (issue #215): under `@media (pointer: coarse)` nothing is selectable and the iOS long-press callout is off (`index.css`), except `input`/`textarea`/`contenteditable`. Read-only content meant to be copied opts in with `select-text`/`select-all`, which also bring the callout ("Copy") back. A mouse selects as before.
- **Botón bloqueado (no disponible, pero responde)**: cuando una acción no cabe por el estado (p. ej. solo puede haber una sesión de entrenamiento a la vez), el botón NO se deja mudo. Patrón: atenuado (`opacity` 0.4–0.5; si el control lleva lima sólido, como el aro del check de `SetRow`, se atenúa solo el glifo, nunca el control entero: el lima translúcido vira a oliva) + `cursor: pointer` + **sin** feedback de hover/pulsación, y al pulsar un aviso que explica por qué. Atenuado sin hover = "no disponible"; que responda = "te digo por qué". `disabled` real se reserva para lo transitorio (cargando, mutación en vuelo), y **eso también se pinta**: atenuado + `LoadingSpinner inline`, nunca un botón intacto que se come la pulsación. Ver `TodaysWorkout` y `DayCard` en ambas plataformas, y `lib/workoutStartAction.js`. `ui/Button` and `ui/IconButton` take `blocked` for this in both apps (`IconButton` also takes `loading`, the transient spinner). A button that CREATES something also drops a second tap while the first is in flight: `useOneAtATimeMutation(mutation).run` (`@gym/shared`), a ref, because TanStack Query publishes `isPending` on a timer (#173, #174). Inside a modal the answer goes inline in the modal, not in a toast: on native `react-native-toast-message` paints under a React Native `Modal` (see `History/ConvertToRoutineDayModal`).
- **A save the user waits for inside a modal** (issue #121): `ui/SaveStatus` (both apps) above the buttons says "slow connection" once the action has been pending `SLOW_PENDING_MS` (`useSlowPending`), and shows the failure inline after it; `ConfirmModal` takes it via `saveStatus`/`error`. What it shows must be the call this opening started, never a screen-wide mutation's `isPending`/`isError` as is: that state carries over from one call to the next. Either track the call (`useAddSessionExerciseAttempt`) or, when the modal cannot close while pending, `reset()` the mutation in the handler that opens it (`handleEndWorkout`). A modal that closes on success waits for the list it changed: the hook's `onSuccess` returns its `invalidateQueries`, or the modal closes onto the old list (#174). Its failure goes inline only, never also as a toast. Its mutation sets `networkMode: 'always'`: with the default `'online'` it pauses offline, the modal waits with no answer and the write fires on its own when the network returns (`useEndSession`, `useAbandonSession`).
- **Exercise names** (issue #127): always through `ui/ExerciseName` (both apps, same props; web also takes a required `as`, the heading tag, with no default so a missing one fails loudly instead of silently dropping the heading level), never a `truncate`/`numberOfLines={1}` at the call site. Up to two lines, then an ellipsis. A list row passes `reserveLines`, so a one-line name takes two lines of height and every row is as tall as the next; a standalone title (modal header) does not, or it shows an empty second line. Line count and line height live in `lib/exerciseNameLayout.js`. Something aligned to the name's first line (the session header's drag handle) is centred in a box one line tall, never nudged with a fixed `paddingTop`. Exception: the share images (`WorkoutSummaryCard`, `PRCard`) are fixed-size and keep their own clamp; letting a name wrap there means re-laying out the image (out of scope of #127).
- **El detalle de rutina NO tiene modo edición** (issue #85): la pantalla siempre pinta las afordancias de edición (asa de arrastre en los días cuando hay 2 o más, swipe para borrar en ejercicios y días (en el día se escucha la cabecera sin el asa y se desliza la tarjeta entera), menú de acciones al pulsar la fila) y el nombre/descripción de la rutina se editan en un modal (`RoutineEditForm` dentro de `RoutineHeader`) con Guardar/Cancelar explícitos. No hay autoguardado: el que había perdía la última pulsación si la pantalla se desmontaba dentro de su debounce. Como no hay deshacer, **la confirmación es la única guarda de cada borrado**: ningún borrado de esta pantalla puede quedarse sin su `ConfirmModal`, y el mensaje debe nombrar lo que se borra. `/routine/:id/edit` sobrevive solo como redirección (`pages/RoutineEditRedirect.jsx`).
- **Overlay a pantalla completa (web)**: siempre vía `Modal` (`components/ui/Modal.jsx`), que bloquea el scroll del fondo fijando el body (`lib/bodyScrollLock.js`: `position:fixed` + `top:-scrollY`, con contador porque los modales se apilan; `overflow:hidden` no basta en iOS Safari). Un `fixed inset-0` a pelo (como el `RestTimer` a pantalla completa, que no encaja en `Modal` por su layout propio) deja que la página de detrás siga scrolleando salvo que llame a `lockBodyScroll`/`unlockBodyScroll` directamente — y reimplementar el bloqueo aparte en vez de reusar ese módulo pisa el contador de `Modal`.

### Color System (CRITICAL)

**Single source of truth**: `apps/web/src/lib/styles.js` y `apps/gym-native/src/lib/styles.js`. Ambos archivos DEBEN tener los mismos tokens de color (objeto `colors` idéntico).

**Rules:**
1. **NUNCA** usar hex/rgba hardcodeados en componentes. Siempre `colors.X` importado desde `lib/styles.js`
2. **Nuevo color** → añadirlo a `colors` en AMBOS `styles.js` (web + native). Añadirlo además a AMBOS `tailwind.config` **solo si se va a usar como clase utilitaria** (`bg-x`, `text-x`); los tokens que solo se usan inline vía `colors.X` (como `teal`, `pink`, `gifBg`) no hace falta duplicarlos en los configs
3. **Tailwind configs** importan desde `styles.js` — nunca hardcodear valores en los configs
4. **Opacidades decorativas** (gradientes, sombras en Landing) → usar constantes `RGB_SUCCESS` / `RGB_PURPLE` exportadas desde `styles.js` con template literals: `` `rgba(${RGB_SUCCESS}, 0.08)` ``
5. **No duplicar tokens semánticos** — si dos tokens tienen el mismo valor hex, usar uno solo (ej: `orange` cubre tanto el acento naranja como el color de dropset)
6. **`success` (lima `#A8E600`) — cuidado con el alpha sobre fondos oscuros.** Al ser amarillo-verde sin azul, en translúcido vira a oliva/caqui. Regla:
   - **Estado "seleccionado/activo"**: SÍ se usa el wash lima suave `successBg` (~0.12) como fondo, combinado con borde + texto lima sólidos. Es el patrón establecido en toda la app (chips/opciones de `NewRoutineFlow`, `OnboardingWizard`, badges como `PlanBadge`, `StreakCard`, etc.) y es el que se debe seguir por consistencia.
   - **Marcar "hecho" o teñir superficies grandes**: NO usar wash lima (viraría a oliva); usar el lima en **sólido** (borde, barra, icono, texto, check) o un neutro elevado (`bgTertiary`).
   - **Primer plano SOBRE lima sólido** (check, icono o texto dentro de un relleno lima `success`/`actionPrimary`): SIEMPRE `bgPrimary` (oscuro), NUNCA `white` — el lima es muy claro y el blanco encima no contrasta. Patrón establecido: `SetRow` (check), `OnboardingWizard`/`NewRoutineFlow` (radios).

**Tokens válidos = las claves del objeto `colors` en `apps/web/src/lib/styles.js`** (idéntico en native). Es la fuente de verdad: léela al elegir token, no la dupliques en docs ni inventes nombres.
⚠️ NO existen `accent`/`accentHover`/`accentBg`/`accentBgSubtle` — el acento naranja es `orange`/`orangeBg`; la acción primaria (lima) es `actionPrimary`/`actionPrimaryBg`.

## Internationalization (i18n)

### Architecture
- All translations live in `packages/shared/src/i18n/locales/{es,en}/` as JSON files
- i18n auto-initializes with Spanish — `t()` works immediately at module load
- Both apps use `react-i18next` for component-level translations
- Language preference persisted in `user_preferences` table (key: `language`)

### Translation namespaces
| Namespace | File | Content |
|-----------|------|---------|
| `common` | `common.json` | Buttons, labels, nav, preferences, offline banner |
| `auth` | `auth.json` | Login, signup, forgot/reset password |
| `routine` | `routine.json` | Routines, days, blocks, superset, chatbot, volume |
| `exercise` | `exercise.json` | Exercises, muscle groups, measurement types |
| `workout` | `workout.json` | Sessions, sets, rest timer, summary, history, PRs |
| `body` | `body.json` | Body weight, body measurements |
| `validation` | `validation.json` | Form validation errors |
| `data` | `data.json` | Reference data: muscle groups, block names, sensations, RIR, set types, measurement type labels |

### How to add user-facing text

**In components** (web/native) — use the `useTranslation` hook:
```jsx
import { useTranslation } from 'react-i18next'

export default function MyComponent() {
  const { t } = useTranslation()
  return <button>{t('common:buttons.save')}</button>
}
```

**In shared lib/hooks/API** — use `t` from `@gym/shared` i18n module:
```js
import { t } from '../i18n/index.js'
return { valid: false, error: t('validation:nameRequired') }
```

**Interpolation** — use `{{variable}}` syntax:
```js
t('routine:deleteConfirm', { name: routine.name })
// "¿Seguro que quieres eliminar "PPL"?"
```

### Rules for new code
1. **NEVER hardcode user-facing strings** — always use `t('namespace:key')`
2. **Add keys to BOTH** `es/*.json` AND `en/*.json` when creating new text
3. **Use existing keys** before creating new ones — check the JSON files first
4. **Namespace by domain** — use the namespace that matches the feature area
5. **Keep keys descriptive** — `routine:day.deleteConfirm` not `routine:msg1`

### Estilo de copy de UI (sin "AI smell")
Los **textos de usuario** (valores en `es/*.json` y `en/*.json`) deben sonar humanos, como los escribiría una persona. Evita los tells típicos de texto generado por IA:
- ❌ **Em dash (`—`)** en copy. Usa punto, coma o paréntesis.
- ❌ **Punto y coma (`;`)** en copy. Parte en frases cortas con punto.
- ❌ Construcciones **`Etiqueta: detalle`** redundantes, relleno grandilocuente ("máxima potencia", "lleva tu X al siguiente nivel"), listas separadas por `—`.
- ✅ Directo y concreto, frases cortas. Como una persona, no como un folleto.

El em dash y el punto y coma los enforza `i18n/copyStyle.test.js`; el resto (tono, `Etiqueta: detalle`, relleno) es juicio de revisión.

⚠️ Aplica SOLO a copy de UI (valores de i18n), **no** a documentación ni comentarios de código (`CLAUDE.md`, `docs/`, JSDoc pueden usar `—`, `;`, etc. con normalidad).

### DB reference data translation
- **Muscle groups** (from `muscle_groups` table): display with `getMuscleGroupName(group)` from `@gym/shared`, which needs the group's `name_en` (select it in the join). With only the Spanish name (the export JSON), look the group up in `useMuscleGroups()` first (see `SharedRoutinePreview`)
- **Block names** (`'Calentamiento'`, `'Principal'`, `'Añadido'`): stored in DB as Spanish identifiers. Use `BLOCK_NAMES.WARMUP` etc. in code logic, `translateBlockName(dbName)` for display
- **User-generated content** (routine names, exercise names, notes): NOT translated — stays in the language the user wrote

### Constants with translated labels
Static constants evaluated at module load use getters or Proxy for lazy translation:
```js
// For new translated constants, use getter functions:
export function getSensationLabels() {
  return { 1: t('data:sensation.1'), ... }
}

// Backwards-compatible proxy exists for: SENSATION_LABELS, SET_TYPE_LABELS
```

### When modifying i18n
1. Edit translation JSON files in `packages/shared/src/i18n/locales/`
2. Always update **both** `es/` and `en/` files
3. Run `npm run test:shared` — tests auto-init i18n with Spanish
4. Run `npm run build` — verify no missing exports

## Database Schema

**Fuente de verdad del estado ACTUAL**: `apps/web/supabase/schema.sql` (dump schema-only generado, commiteado). Consulta ESE archivo para saber qué tablas/columnas/constraints/RPCs existen HOY. Las migraciones (`apps/web/supabase/migrations/`) son el ledger append-only para *aplicar* cambios, malas para *consultar* el estado actual (p. ej. `routine_blocks` se creó y luego se eliminó en la 031). Regenerar con `npm run db:schema` **desde `apps/web`** (requiere Docker, y las `GYM_SUPABASE_*` en el `.env`/`.env.local` de `apps/web` — sin ellas la CLI muere con un `ProjectConfigParseError` que no nombra ni variable ni archivo, ver issue #63 al final de este documento; desde la raíz la CLI se inventa otro proyecto y crea un `supabase/` vacío ahí). ⚠️ Ese script empieza por `supabase db reset`, que reconstruye la BD **local** desde cero: es justo eso lo que garantiza `schema.sql == migraciones`, así que **no lo saltes dumpeando a secas** (sin reset el dump refleja tu BD local tal cual, migración nueva sin aplicar incluida, y la revisión de `/gate` no lo detecta: solo mira que `schema.sql` esté en el diff — así se perdió la RPC `duplicate_routine_day` del snapshot, ver `docs/DECISIONS.md`). Desde el issue #59 el CI **sí** compara el contenido: reconstruye la BD desde las migraciones y falla si el dump no coincide con el `schema.sql` commiteado, así que un snapshot desfasado ya no llega a `main` — pero te enteras en el CI, no antes de pushear. El gate `schemaDrift` de `/gate` (`npm run db:check-drift`) adelanta ese mismo diff a antes del commit, pero **se salta** si el stack local no está levantado o si la BD no tiene aplicadas exactamente las migraciones del árbol, así que sigue habiendo que comprobar que `schema.sql` viaja en el diff junto a la migración. El reset no cuesta nada: `supabase/seed.sql` recrea el usuario `e2e@local.test` en cada uno y los e2e ya resetean la BD ellos mismos, así que la local es desechable por diseño. El checklist de "cuando se modifique el modelo de datos" vive en `docs/routine-io.md`. Rationale y gotchas en `docs/DECISIONS.md` (issue #19). El diagrama de abajo es solo orientación de alto nivel.

**Permisos**: los de los roles de la API (`anon`, `authenticated`, `service_role`) se conceden en migraciones (ver 057), ya NO se heredan de los default privileges de la imagen de Postgres, que dejó de darlos. Una tabla nueva necesita su GRANT (o los default privileges ya restaurados) o la app responde 42501. Lo que protege los datos es RLS, no la ausencia de GRANT.

**Function EXECUTE** (issue #115): since 066 a new function is executable only by its owner (no PUBLIC, no API role), in local and production alike. So every migration that creates a function, or recreates one with DROP + CREATE (that drops its grants), ends with its grants:
- An RPC: `REVOKE EXECUTE ON FUNCTION f(args) FROM PUBLIC, anon;` + `GRANT EXECUTE ON FUNCTION f(args) TO authenticated, service_role;`. The explicit `anon` matters: production's older image presumably granted it directly (reproduced locally, not verified in production), and a direct grant survives a revoke from PUBLIC.
- A helper called inside RLS policies: `GRANT EXECUTE ... TO anon, authenticated, service_role` (a policy without `TO` also runs for anon, and without EXECUTE it answers 42501 instead of an empty result), and add it to `ANON_ALLOWED` in `apps/web/scripts/functionGrants.js`. It must reveal nothing to a caller without a session (see `is_admin`).
- A public read by an unguessable token (`get_shared_routine`, SECURITY DEFINER): `GRANT EXECUTE ... TO anon, authenticated, service_role` and add it to `ANON_ALLOWED`. It must return NULL without a valid token and reveal only what the token was created to share. The tables keep their owner-only RLS: a policy cannot see the token, so it would expose every shared row to any logged-in user.
- A function no API role should call: add it to `INTERNAL_ONLY` in the same file.
A forgotten GRANT means 42501 for every logged-in user. `npm run db:check-grants -w apps/web` catches it (CI runs it after `supabase start`; locally it refuses to answer until the database holds exactly the tree's migrations, so run `npx supabase db reset` after writing one); `schema.sql` and `db:check-drift` cannot, because `db:dump` only dumps `public` and the default that closes new functions is global.

**Reads that must see every row** (a whole history, its records): PostgREST cuts each response at `max_rows` (1000 locally; production's value is not in the repo) without any error. They go through `api/fetchAllRows.js`, selecting `id` (pages are deduped by it) and with an order that ends on a unique key, or pages skip and repeat rows. Known reads that still don't: `fetchExerciseBests` (PR detection), `fetchBodyWeightHistory`, `fetchBodyMeasurementHistory`.

**The PR rule lives twice** (issue #196): which records an exercise gets is `getPRMetrics` (`lib/sessionStatsCalculation.js`: end of session, live trophy) and its SQL mirror `pr_metrics` (`recalculate_exercise_prs_for_user`, behind the RPC `recalculate_exercise_prs`, after an edit). Change both together: `npm run db:check-pr-parity -w apps/web` (CI, after `supabase start`) compares them on every field combination. So does the 1RM formula (issue #194): `calculateEpley1RM` (a new set) and `epley_1rm` (`convert_user_weights` recomputes `best_1rm` from the converted sets with it, never scales it); the same check compares them on a grid of 6 million sets, and which exercises store `best_1rm` (`getTrackableMetrics` and `stores_best_1rm`).

**Which set gets the trophy** (issue #225): live, `computeExercisePRSetNumbers` marks every set that was a record when it was done, so 100, 105 and 110 × 5 get three trophies. In History, `findPRSetNumbers` marks the set each record stored in `exercise_session_stats` came from (only the 110), and it is the only place that maps a stored record to a set. A new `is_pr_*` column needs its entry in `PR_RECORD_SET_FINDERS` (`null` if no single set holds it, like volume): a test reading `schema.sql` fails until it has one.

```
muscle_groups ← exercises (muscle_group_id)
    ↓
routines → routine_days → routine_exercises (→ exercises)

workout_sessions → session_exercises → completed_sets
```

Key relations:
- `exercises.muscle_group_id` → Single muscle group per exercise
- `routine_exercises` → Config del ejercicio en un día de rutina (series, reps, rir, notas); cuelga de `routine_days` vía `routine_day_id` (ya NO existe `routine_blocks`; el calentamiento es `is_warmup`, la superserie es `superset_group`)
- `session_exercises` → Ejercicio realizado en una sesión (referencia opcional a `routine_exercise_id`)
- `completed_sets` → Series realizadas, cuelgan de `session_exercises`. Tiene columna propia para los 7 campos de medición (`weight`, `reps_completed`, `time_seconds`, `distance_meters`, `calories_burned`, `level`, `pace_seconds`); cuáles se usan lo decide el ejercicio
- `routine_exercises.target_field` (+ snapshot en `session_exercises`) → **de qué campo habla el objetivo** guardado en `reps` (que es texto libre: "8-12", "20min", "5km"). El valor mantiene el nombre `reps` por historia. `routine_exercises.level` = nivel de máquina prescrito. Papeles de los campos (progresable / objetivo / resultado) en `lib/measurementFields.js`; resolver SIEMPRE con `resolveTargetField(row.target_field, trackedFields)`
- `exercises.tracked_fields` (`measurement_field[]`, 1 a 3) → **qué mide** el ejercicio. Sustituye al enum `measurement_type` (12 combinaciones cerradas). De ahí se derivan columnas de la fila, validación, formato, métricas de stats y de PR: ver `lib/measurementFields.js` y resolver SIEMPRE con `resolveTrackedFields(exercise)`
- **Fields have a direction** (`getProgressionDirection`, issue #202): `assistance` (assisted machines; stored in `completed_sets.weight`, in the weight unit, never together with `weight`) is better LOWER, and its 0 (a set without help) is the best value. Code that compares or aggregates set values or `best_*` columns goes through the field's direction and treats 0 as a value (`== null`, never `||`). A new reader of bests is added to `lib/assistanceDirection.test.js` in the same change

Deletion strategy:
- `exercises` → Soft delete (`deleted_at`). Necesario porque sesiones pasadas referencian ejercicios.
- `routines`, `routine_days` → Hard delete con CASCADE. No hay historial que las referencie directamente (las sesiones guardan copia de nombres).
- `routine_exercises` → Hard delete con CASCADE desde `routine_days`.

### Unidades de peso (por ejercicio + gimnasio)
- Unidad resuelta en **runtime**, NO almacenada por serie: `resolveWeightUnit(unidad(ejercicio,gym), prefs)` = `(ejercicio,gym) > preferencia global > 'kg'`. Hook DRY `useResolvedWeightUnit(exerciseId, gymId)` (web+native).
- Vive en `user_exercise_gym_units(user_id, exercise_id, gym_id, weight_unit)`. En `user_exercise_overrides` **no hay peso** (notas + unidad de distancia, que no depende del gym).
- **No hay almacenamiento canónico (`weight_kg`)**: stats/PRs/gráficas ya están segregados por gym (cada `(ejercicio,gym)` es coherente en una unidad y nunca se compara entre gyms). **Nunca comparar/agregar pesos crudos entre gyms distintos.**
- Cambiar la unidad de un ejercicio afecta **solo al gym activo** (`useChangeWeightUnit` scope `'exercise'` con `gymId`; convierte datos con el RPC `convert_user_weights`).
- Única vista cross-gym (overlay multi-gym del historial): convierte al vuelo con `convertWeightValue` + `unitByGym`. Detalle y rationale en `docs/DECISIONS.md`.

### Unidad de distancia (por ejercicio)
- `m`/`km` es **presentación y entrada**, nunca almacenamiento (la BD siempre en `distance_meters`). Cambiarla **no convierte datos**.
- Resolver SIEMPRE con `resolveDistanceUnit(override, exercise)` / `useResolvedDistanceUnit(exercise)`: `user_exercise_overrides.distance_unit` > `exercises.distance_unit` > `'m'`. La escala la fija el EJERCICIO (remo en metros, cinta en km), no una preferencia global, y **no hay eje de gimnasio** (a diferencia del peso).
- Overrides de todos los ejercicios en una query: `useUserExerciseDistanceUnits()`.
- **El ritmo va siempre por kilómetro** (`PACE_DISTANCE_UNIT`), nunca compuesto con la unidad de distancia. Porqué en el JSDoc de `PACE_DISTANCE_UNIT` (`lib/measurementFields.js`).

## Autonomía
- No pidas permiso ni confirmación para ninguna acción (editar archivos, ejecutar comandos, crear/borrar, refactorizar, etc.). Actúa directamente.
- **Única excepción**: hacer `git commit` — para eso sí pide confirmación antes.

## Definición de "terminado" (aplicar MIENTRAS codificas, no al final)
Estos estándares ya están detallados en las secciones de abajo. El objetivo es cumplirlos desde la primera pasada, no que los cace una revisión posterior (`/gate` es la verificación final: no debería encontrar nada nuevo).
- **DRY primero (web+native)**: si una lógica se va a repetir en web y native, extráela a `packages/shared/src/lib/` como función pura ANTES de construir los componentes. La paridad web/native garantiza duplicación si no lo haces.
- **Lógica fuera de hooks/componentes**: cálculos, transformaciones y resolución van a `lib/` como funciones puras; hooks y componentes solo orquestan.
- **Tests con el código**: al crear una función en `lib/` o una API en `api/`, escribe su `.test.js` en el mismo momento (happy path + edge cases: null/0/vacío/límites).
- **Razona efectos y carreras**: si un hook dispara una escritura o side-effect, considera múltiples montajes simultáneos que comparten la misma query (guard a nivel de módulo, idempotencia, unique constraints).
- **i18n (es+en) y tokens de color** desde el primer momento — nunca hardcodear strings ni hex/rgba.
- **Al delegar UI a subagentes**: dales ya los utils compartidos creados (nombres/firmas) para que no reimplementen lógica; revisa su salida contra DRY y paridad.
- **Verifica antes de dar por terminado**: `npm run lint`, `npm run test:shared` y `npm run build` en verde.

## Contexto para futuros agentes (documentación durable en el repo)
Cada cambio debe dejar **en el repositorio** (no solo en memorias externas) lo necesario para que una sesión/agente futuro, sin contexto previo, entienda **por qué** se tomó una decisión y **cómo** está implementado algo no evidente. Dónde va cada cosa:
- **Convenciones / arquitectura / patrones nuevos o cambiados** → actualizar este `CLAUDE.md` (p. ej. nueva categoría de token, nuevo archivo crítico en `lib/`, nueva convención).
- **Decisiones no obvias y "cómo se implementó X" a nivel feature** → entrada en `docs/DECISIONS.md` (fecha, qué, **por qué**, alternativas descartadas, gotchas). Ej.: por qué una subcarpeta concreta en un bucket, por qué una dependencia nativa concreta, por qué una versión de esquema. **El listón: ¿una sesión futura leyendo el código podría plausiblemente deshacer esto?** Si el porqué se ve en el código, no hay entrada; si es un hecho sobre cómo funciona algo y no una elección entre opciones, va al README. **La mayoría de los cambios no producen ninguna entrada** — hinchar el log es lo que hace que deje de leerse, y eso cuesta más que la entrada que falta.
- **Podar `DECISIONS.md` es parte de tocarlo**: borra las entradas cuyo código ya no existe o cuya decisión se revirtió. Git guarda el historial; este fichero guarda solo lo que sigue siendo carga. Poda cuando toques el código que una entrada describe — nunca tires una entrada viva para hacer sitio.
- **"Porqué" local no evidente** (valor mágico, workaround, orden que importa) → comentario inline con el *por qué*, no el *qué*.
- **Env vars / config nuevas** → `.env.example` de ambas apps + descripción. Que estén declaradas lo enforza `apps/web/src/test/envExample.test.js`; la descripción no.
**Escueto y denso**: este contexto crece sin límite y lo cargan agentes futuros, así que cada línea debe aportar algo **no derivable leyendo el código**. Nada de relleno ni de repetir lo que ya está en el código o aquí. No documentar lo obvio: apuntar solo a decisiones, trade-offs, gotchas e implementaciones no triviales, en el mínimo de palabras que preserve el valor.

## Git Commits
- Spanish commit messages
- One feature/fix per commit
- No co-author or AI attribution lines

## PRs
**Al crear una PR en este repo (`gh pr create`):** título en inglés, Conventional Commits (`feat: ...`, `fix(scope): ...`, `chore: ...`). El check `Formato Conventional Commits` rechaza el título sin ese prefijo (el idioma no lo comprueba). La descripción/body sí va en español.

`main` solo permite **squash merge** (sin merge commit ni rebase): cada PR aterriza como un único commit cuyo mensaje es el título de la PR (`squash_merge_commit_title: PR_TITLE`). Ese commit es lo que `scripts/bump-version.js` escanea para decidir el bump semántico: por eso el título de la PR lleva ese formato (lo exige el workflow `pr-title.yml`, check requerido).
- `main` NO exige "pull request obligatoria" en branch protection (solo status checks) para que `version.yml` pueda pushear el commit de bump directamente a `main` tras cada merge. Tampoco exige "rama al día", para que ese commit de bump no deje cada PR abierta pendiente de "Update branch".
- **`version.yml` pushea con `secrets.RELEASE_TOKEN` (PAT del dueño del repo), no con `GITHUB_TOKEN`.** Los required status checks bloquean CUALQUIER push a `main`, no solo el botón de merge — el bot de Actions no es admin del repo y no tiene bypass. Un PAT de un admin sí lo salta (`enforce_admins: false`). Detalle y alternativas descartadas en `docs/DECISIONS.md`.
- **Producción se despliega desde `deploy.yml`, no desde Vercel**: al pasar el CI de `main`, primero `supabase db push` y después la web con la CLI de Vercel (auto-deploy de `main` apagado en `vercel.json`). Una migración ya no se aplica a mano antes de fusionar. Por qué en `docs/DECISIONS.md`.

**Store release:** what is still pending before the native apps go to the stores (opening share links in the app, env vars for EAS builds) is listed in `docs/store-release.md`. Add to it whatever a web-only shortcut leaves for later.

## What NOT to Do
- ❌ TypeScript
- ❌ Multiple components per file
- ❌ Hooks scattered across many small files
- ❌ Generic names (`utils.js`, `helpers.js`)
- ❌ Deep folder nesting (max 2 levels in components)
- ❌ Inline styles (use Tailwind)
- ❌ Hardcoded color values (`#xxx`, `rgba(...)`) in components — use `colors.X` from `styles.js`
- ❌ Magic numbers (use constants)
- ❌ console.log in committed code
- ❌ Business logic in apps/ (belongs in packages/shared/src/lib/)
- ❌ Hardcoded user-facing strings (use `t()` from i18n)
- ❌ Inputs numéricos crudos (`<input type=number>` / `<TextInput keyboardType>` numérico) → usar `CaretEndInput` (web) / `NumberTextInput` (native) para el cursor-al-final al enfocar; `<Input type=number>` (web) ya lo hereda. Lo enforza el lint. Si el valor es solo una sugerencia (gris), `selectTextOnFocus` lo selecciona entero para que lo tecleado lo sustituya (#67). Ver `docs/DECISIONS.md`
- ❌ `<input type="number">` para valores CON decimales (peso, distancia, medidas). El navegador decide el separador según SU locale: en uno de punto, teclear "82,5" guarda **825** sin avisar. Usar `DecimalInput` (o `<Input decimal>`) — web; native ya sanea la coma. Los enteros sí van en `type=number`. Ver `docs/DECISIONS.md`
- ❌ Devolver las flechitas a los `input[type=number]` de web: `index.css` las quita **globalmente** a propósito (en móvil no se usan y Chrome les reserva ~14px DENTRO del input, que en columnas estrechas recortan el valor). Decisión de app, no parche de una pantalla
- ❌ Adding translation keys to only one language (must add to both es/ and en/)
- ❌ Defaults silenciosos en el parseo de formularios (`parseInt(x) || 3`). Un campo obligatorio se **valida** y se muestra el error inline; el parser no inventa valores. Ver `routineExerciseForm.js` y `docs/DECISIONS.md`
- ❌ Etiquetas de unidad dentro de la fila de serie de la sesión (`nv ×`, `s`, `kcal`) ni anchos fijos en sus inputs. La unidad va en la **cabecera** de columna (`getSetColumns`) y la fila solo lleva inputs `w-full` en tracks `minmax(0,1fr)` — si no, la fila desborda la card. Mismo grid mida lo que mida el ejercicio. Ver `docs/DECISIONS.md`
- ❌ Pintar una duración en segundos crudos (`{timeSeconds}s`, `1200 s`) o pedirla en dos cajas mm+ss. Display: `formatDuration()`. Entrada: `SetValueInput` con campo `time`/`pace` (relleno por dígitos, `durationInput.js`). No hay unidad de tiempo configurable
- ❌ Pintar o teclear una distancia en metros crudos porque «es lo que hay en BD». La unidad la decide el ejercicio (`resolveDistanceUnit`), y quien la pinta convierte: `formatFieldValue`/`getSetColumns` ya lo hacen, y en la edición del historial la conversión sale de `column.unit`, la misma que rotula la cabecera
- ❌ Rangos numéricos fijos para campos que dependen de lo que mide el ejercicio. El esfuerzo usa dos escalas (RIR `-1..3` si mide reps, RPE `1..5` si no): usar `getEffortOptions()` / `isValidEffortValue()`, nunca `min=0 max=5`
- ❌ Pintar un valor de esfuerzo crudo (`RIR {rir}`, `` `@${rir}` ``, `String(rir)`). Siempre `formatEffortBadge(value, trackedFields)` — en RPE el número guardado es un índice interno, la palabra es el dato. Si el componente tiene el `exercise`, resuelve los campos con `resolveTrackedFields(exercise)` (fallback único de lectura); si no lo tiene, recíbelos como prop. Ver `docs/DECISIONS.md`
- ❌ Adivinar de qué campo habla el objetivo de una rutina a partir de `tracked_fields`. El campo se GUARDA (`routine_exercises.target_field`) y se lee con `resolveTargetField()`; `getDefaultTargetField()` es solo el default del formulario y la lectura de filas antiguas. Y para comparar el objetivo con lo hecho hace falta su unidad: `parseTargetRange(target, targetField)`, que devuelve null si "20" no dice si son segundos o minutos
- ❌ Asumir que lo que se progresa es el peso ("Sube el peso" fijo, `currentWeight`, exigir peso + reps). El progresable lo decide `getProgressableField()`: peso si el ejercicio lo mide, NIVEL si no (en un cardio el nivel juega el papel del peso). Ver `docs/DECISIONS.md`
- ❌ Comparar un esfuerzo real con el prescrito a mano (`real >= objetivo`). La escala invierte el sentido (RIR: más alto = más fácil; RPE: más alto = más duro) → `metEffortTarget(real, objetivo, trackedFields)`
- ❌ Writing an active session's set to `completed_sets` outside the sync queue (issue #179). Checking, editing, unchecking, effort, notes, set type and video all do the same: change the store, `markSetDirty`, `drainPendingSets()`. The queue entry says "this set changed" and the drainer sends whatever the store holds then, one request at a time; a second write path (a direct UPDATE, an immediate upsert) can land after a newer one and write the old value back, or resurrect an unchecked set. Known bug that still writes outside it: a mid-session gym change (`change_session_gym`, sent by `useSyncPendingGymChange`) writes its snapshot of the converted weights itself, unordered with the queue, so an edit made after an offline gym change can be overwritten by the older snapshot. Without an auth session supabase-js sends the anon key, and under RLS a delete matches no row without an error (#227): the drainer checks for a user token before each send, but a token lapsing between that check and the request still sends a delete that reads as saved, and writes outside the queue (`deleteWorkoutSession`) have no check at all
- ❌ Meter en la fila de serie nada que no sea un dato de la serie (referencia de la última vez, aviso de progresión, timer). Van a la subfila `SetRowMeta`, siempre en el mismo sitio, o roban ancho a los inputs. Ver `docs/DECISIONS.md`
- ❌ Reordering a list with a drag wired by hand in the screen. Drag lives in `ui/SortableList.jsx` (web, `@dnd-kit`) and `ui/DraggableList.jsx` (native, RNGH + Reanimated), with the same API (`items`/`renderItem`/`onReorder(from, to, activeId)`/`disabled`, optional `collapseForDrag`/`resolveDrop`/`getDragPreview`/`withDropSlot`; native also takes the `scrollRef`). Drag **always starts on a handle** (`ui/DragHandle.jsx`), never on the whole row: that keeps the card's press, the header menu and finger scrolling intact. The row gets an opaque `dragHandleProps` and imports nothing from the gesture library. **The position menu stays**: it is the only screen-reader path. The arithmetic (where it lands, how far a neighbour moves, auto-scroll speed) is in `lib/dragReorder.js`; its functions carry `'worklet'` because native calls them from the UI thread (`babel-preset-expo` already configures the worklets plugin; the Reanimated 3 one is NOT added, see the comment in `babel.config.js`). A **superset exercise list** (a routine day's block AND the active session's block) renders through ONE component per app, `ui/ExerciseRowList.jsx`: the screen passes only what a row shows (`renderExercise`/`renderHeader`) and its card slices (`getSliceStyle`/`getSlotStyle`); the rows, drop slot, handle rule and position menu live there, never copied into a screen. It is a FLAT list of rows (one header and one footer per superset plus one row per exercise, `buildExerciseRows`), not nested lists, and each row paints its slice of the purple card (by `kind`: the header the top edge, each member the sides, the footer the bottom) with padding and gap INSIDE its own height, because the arithmetic sums row heights. Where each row can land lives ONLY in `lib/exerciseOrder.js`, never in the component: a header moves its whole run and never changes membership; an exercise can land in any slot and **its membership comes from the slot** (`resolveMembershipDrop`: with a header or a member of a run right above, it joins that run, including right above its footer, which is how it lands last; below a footer or anywhere else it is individual). Only the vertical position decides: the footer row is what tells "last in the superset" from "first after it", which are the same slot without it. The owner rejected a horizontal gesture for that. The list gets the rules as `collapseForDrag`/`resolveDrop` (bound with `allowMembershipChange`) and `getDragPreview` (`getMembershipDropPreview`), and the drop resolves through `applyRowDrop` with the same index: the preview is exactly what is saved. The preview is painted by the GAP, not by the row in flight: with `withDropSlot` the row follows the pointer flush (web through a `DragOverlay`) and the list paints `renderItem` with `isDropSlot` in the gap, at the row's height, as a slice of the purple card or empty. That is what keeps the card's sides continuous while dragging; a row in flight never lines up with them. The exercise list also passes `animateShift={false}`: rows jump instead of sliding, because each row slides at its own moment (only the one crossed moves) and mid-slide the card would show holes. No drag creates a superset. Which rows get a handle is `canDragExerciseRow`: a member of a run of more than one always (even as the block's only unit), a header or an individual only with another unit to pass, and the member of a one-member superset never (it leaves through the action sheet). The **position menu keeps the old restriction**: the header goes through `moveSuperset` and an exercise through `getExerciseReorderScope` + `moveExercise`, so a member only moves within its run and the menu never changes membership. A handle blocks its row's swipe **on press** (`onPressStart`/`onPressEnd` of `DragHandle` → `blockedRef` of `useSwipeToDelete`), not when the drag activates: the swipe is classified earlier (web on the first `pointermove`, native inside `onMoveShouldSetPanResponder`)
- ❌ Writing `superset_group` on an existing routine exercise from the list without placing the row in the same write. A superset is a run of CONSECUTIVE rows (`groupExercisesBySupersetId`), so a group written in place renders the superset as two purple cards with the same label. From the list, membership changes only through `setRoutineExerciseSupersetGroup` or `reorderRoutineExercises` (items carrying `supersetGroup`; the RPC writes `superset_group` only when the key is present, and rejects a payload spanning two days), both placing through `placeInSuperset`. In the session, only through `reorderSessionExercises` items (same contract, whole session warm-up first, rejects two sessions), and it writes the SESSION only. A superset change made there (create via «Hacer superset con…» = `createSuperset`, join, leave, reorder inside) reaches the routine only when the user answers «También en la rutina» (`useSessionExerciseReorder`, asked after the session write succeeds): `buildRoutineSupersetSync` (`lib/sessionSupersetSync.js`) carries over ONLY the changed runs and leavers to the day read from the DB, never the session's whole order (the session may have extras, removals, replacements), and writes it through `reorderRoutineExercises`. `moveRoutineExerciseToDay` may null it: leaving the day cannot split anything. Known bugs that still write it unplaced: the edit form's superset select (`apps/web/src/pages/RoutineDetail.jsx`, `apps/gym-native/src/components/Routine/ExerciseConfigForm.jsx`), the session edit form's superset select (`EditSessionExerciseModal` → `useUpdateSessionExerciseFields`), adding into a superset (`addExerciseToDay`, which appends at the end of the day), session → routine propagation (`updateSessionExerciseFields` in `api/sessionExercisesApi.js`), and the superset selectors spanning both blocks (`getExistingSupersetIds(allExercises)` in both `DayCard.jsx`)
- ❌ Reimplementar por plataforma las reglas de un gesto de fila. Cuándo un movimiento cuenta como swipe (dominancia 2:1 sobre el eje vertical, distancia medida solo en `dx`) y cuánto se mueve la fila viven en `lib/swipeGesture.js` (`shouldClaimSwipe`/`clampSwipeOffset`), y `blocked` entra en la DECISIÓN de reclamar, no después, para que el futuro arrastre-para-reordenar pueda impedirlo. Lo que sí se duplica a propósito es recordar en qué quedó el gesto: native tiene que clasificarlo dentro de `onMoveShouldSetPanResponder`, un predicado síncrono que no puede consultar estado compartido. Esa parte vive UNA vez por plataforma en `hooks/useSwipeToDelete.js` (web y native): una fila nueva con swipe la usa, no la copia. Ver `docs/DECISIONS.md` (issue #78)
- ❌ A bare `navigate(-1)` on web (lint bans it): with the screen opened directly (reload, link, PWA resume) nothing of the app is behind and it leaves the app. Back goes through `PageHeader fallbackTo` or `goBack(navigate, fallbackTo)` (`apps/web/src/lib/historyBack.js`), which reads React Router's internal `history.state.idx` (kept on replace, unlike `location.key === 'default'`); `e2e/backNavigation.spec.js` fails if an upgrade drops it
- ❌ Differences between web and native — all screens must have the same appearance, section order, and functionality on both platforms unless technically impossible

## What TO Do
- ✅ One component = one file
- ✅ Hooks grouped by domain
- ✅ Index files for exports
- ✅ Descriptive names without abbreviations
- ✅ Comments only when logic isn't self-evident
- ✅ Handle loading/error states in components
- ✅ Extract business logic to `packages/shared/src/lib/` utilities
- ✅ Keep components "dumb" (UI only)
- ✅ Thin wrappers in apps/ inject platform callbacks, shared hooks do the work
- ✅ All user-facing text via `t()` — in components via `useTranslation()`, in shared code via `import { t } from '../i18n/index.js'`
- ✅ Translation keys in both es/ and en/ JSON files
- ✅ Instrucciones de un ejercicio nuevo del sistema (`instructions`: setup, execution, cues, mistakes): escríbelas con el prompt de `docs/exercise-instructions-prompt.md`
- ✅ When working on web + React Native shared features, always verify changes work on BOTH platforms. Never assume web-only changes are sufficient

## Component Architecture: Dumb Components + Testable Utils

### Principle
All business logic should be extracted to utility functions in `packages/shared/src/lib/`. Components should only handle:
- UI rendering
- Event handling (calling utils/hooks)
- Local UI state (open/closed, hover, etc.)

### When to Extract Logic to `lib/`

Extract when logic:
- Is more than 5-10 lines
- Contains calculations or transformations
- Has multiple branches/conditions
- Could be reused elsewhere
- Needs unit testing

### Utility File Organization

| Logic Type | File | Example Functions |
|------------|------|-------------------|
| Date/time formatting | `dateUtils.js` | `formatFullDate()`, `formatRelativeDate()` |
| Time/duration | `timeUtils.js` | `formatDuration()`, `formatSecondsToMMSS()`, `calculateDurationMinutes()` |
| Workout calculations | `workoutCalculations.js` | `calculateEpley1RM()`, `calculateTotalVolume()` |
| Session transforms | `workoutTransforms.js` | `transformWorkoutSessionData()` |
| Set operations | `setUtils.js` | `isSetDataValid()`, `formatSetValue()` |
| Calendar logic | `calendarUtils.js` | `generateCalendarDays()` |
| Array operations | `arrayUtils.js` | `reorderArrayItem()`, `filterExercises()` |
| Form validation | `validation.js` | `validateSignupForm()`, `validateRoutineForm()` |
| Campos de medición del ejercicio | `measurementFields.js` | `resolveTrackedFields()`, `normalizeTrackedFields()`, `tracksReps()` |
| Papeles de los campos (objetivo / progresable) | `measurementFields.js` | `resolveTargetField()`, `getTargetableFields()`, `getDefaultTargetField()`, `getProgressableField()`, `getDefaultTarget()` |
| Progresión por serie (doble progresión) | `progressionUtils.js` | `parseTargetRange()`, `shouldSuggestProgression()`, `getProgressionLabel()` |
| Direction of a field (assistance: lower is better, 0 is a value) and the least assisted set | `progressionUtils.js`, `workoutCalculations.js` | `getProgressionDirection()`, `findLeastAssistanceSet()`, `getLeastAssistance()` |
| Escala de esfuerzo (RIR/RPE) | `effortScale.js` | `getEffortOptions()`, `isValidEffortValue()`, `formatEffortBadge()`, `metEffortTarget()` |
| Acción de los botones de arrancar entrenamiento | `workoutStartAction.js` | `getFreeWorkoutAction()`, `getRoutineDayAction()`, `isSessionAlreadyInProgressError()` |
| Acción del botón de borrar gimnasio (recuento de sesiones sin confirmar ≠ 0) | `gymUtils.js` | `getGymDeleteAction()` |
| Startup auth check: which `getSession()` failures say nothing about the stored session (no network, a stolen web lock) and must not wipe it (#221) | `authSession.js` | `isInconclusiveSessionError()`, `parseStoredSession()` |
| Columnas de la fila de serie (sesión) | `setColumns.js` | `getSetColumns()` |
| Sync queue of the active session's sets, what ending a workout does with what is left in it, and what a set and a collapsed card show of it (slow / rejected, #210) | `pendingSetsSync.js` | `drainPendingSets()`, `buildUpsertPayloadFromStore()`, `isRetryableError()`, `getUnsavedSetsError()`, `describeEndSessionError()`, `getSetWaitingSince()`, `getExerciseWaitingSince()`, `getSyncStatus()` (read by `useSetSyncStatus`/`useExerciseSyncStatus`) |
| Input de duración por dígitos (mm:ss) | `durationInput.js` | `durationDigitsToSeconds()`, `secondsToDurationDigits()`, `formatDurationDigits()` |
| Form de config de ejercicio en rutina/sesión | `routineExerciseForm.js` | `buildExerciseConfigForm()`, `validateExerciseConfigForm()`, `parseExerciseConfigForm()` |
| Form de override de ejercicio del sistema (notas + unidad) | `exerciseOverrideForm.js` | `buildExerciseOverrideForm()` |
| AI prompts / routine JSON format (with the system catalog, and whether the prompt can be copied yet) / parsing the routine JSON the user pastes or uploads | `routineIO.js` | `buildChatbotPrompt()`, `ROUTINE_JSON_FORMAT`, `formatExerciseCatalog()`, `getPromptCatalogStatus()`, `parseRoutineJson()` |
| Onboarding recommendation (the funnel, up to two goals, why a goal falls back, which goal chips are dimmed or blocked, the days note) | `recommendTemplate.js`, `routineWizardOptions.js` | `recommendTemplate()`, `getGoalGuidance()`, `formatGoalGuidance()`, `getGoalChips()`, `getTemplateDaysNote()`, `getViableTemplates()` (what the user can do), `toggleGoal()`, `getGoalLabel()` |
| Explaining the onboarding recommendation (why it is the user's, up to two alternatives and why, the template's week, what goes behind "see all") | `explainRecommendation.js`, `routineTemplates.js` | `explainRecommendation()`, `formatRecommendationReason()`, `formatAlternativeWhy()`, `formatChoiceDaysNote()`, `groupTemplateChoices()`, `getTemplateDayNames()` |
| Matching ejercicio→catálogo (import) | `exerciseMatch.js` | `normalizeExerciseName()`, `buildExerciseIndex()`, `resolveExerciseId()` |
| Gesto de fila (swipe para borrar) | `swipeGesture.js` | `shouldClaimSwipe()`, `clampSwipeOffset()` |
| Past session → new routine day (History) | `sessionToRoutineDay.js` | `buildRoutineDayFromSession()`, `getConvertToRoutineDayState()`, `getRoutineDayErrorKey()` |
| Aritmética del arrastre-para-reordenar | `dragReorder.js` | `getDropIndex()`, `getDragShift()`, `getAutoScrollSpeed()` |
| Orden de los ejercicios de un bloque (unidades, filas, arrastre, menú) | `exerciseOrder.js` | `getBlockUnits()`, `moveExercise()`, `moveSuperset()`, `getExerciseReorderScope()`, `buildExerciseRows()`, `collapseForDrag()`, `resolveRowDrop()`, `rowDropToMove()`, `placeInSuperset()`, `resolveMembershipDrop()`, `getMembershipDropPreview()`, `canDragExerciseRow()`, `membershipDropToPlacement()`, `applyRowDrop()`, `idsToOrderItems()`, `getSupersetPartnerIds()`, `createSuperset()` |
| Session superset change → routine day («Solo hoy / También en la rutina») | `sessionSupersetSync.js` | `getSessionSupersetChange()`, `mapSupersetChangeToRoutine()`, `buildRoutineSupersetSync()` |
| Cuerpo desplegado de un día y aplicación de un orden a su caché (rutina y sesión) | `routineDayLayout.js` | `getRoutineDayLayout()`, `applyExerciseOrder()`, `applyExerciseOrderToBlocks()`, `placeInSupersetForBlocks()` |
| Exercise name layout (two lines, reserved height) | `exerciseNameLayout.js` | `getExerciseNameLineHeight()`, `getExerciseNameLinesHeight()` |
| Routine share link (URL, way back after login, public preview) | `routineShare.js` | `buildRoutineShareUrl()`, `savePendingSharedRoutine()`, `takePendingSharedRoutine()`, `buildSharedRoutinePreview()` |
| Exercise search (words in any order, typo tolerant) | `textUtils.js` | `tokenizeSearchQuery()`, `matchWordPrefix()`, `createSearchRanker()` (one per search, memoizes the typo matching), `compareSearchRanks()` (run by `filterExercises()`) |
| Home records card: the week's records by session and exercise, and their count (the card's number) | `weeklyPRs.js` | `buildWeeklyPRs()` |
| Week Home shows (streak card + stats row): its reference date, query range, total minutes, relative labels, when it goes back to the current week | `homeUtils.js` | `getCycleReferenceDate()`, `getWeekQueryRange()`, `getCycleTotalMinutes()`, `getViewedWeekLabel()`, `shouldResetViewedWeek()`, `selectViewedCycleOffset()` |
| Exercise picker "Recent" section (latest done exercises) | `recentExercises.js` | `getRecentExercises()`, `getVisibleRecentExercises()` |
| Exercise picker filters (option lists, "Clear filters" offer) | `exerciseFilters.js` | `getMuscleGroupFilterSections()`, `getEquipmentFilterSections()`, `hasActiveExerciseFilters()`, `shouldOfferClearFilters()` |
| Exercise history routine filter (each session's mark, the selector's segments) | `routineMembership.js` | `classifyRoutineMembership()`, `filterByRoutineMembership()`, `getHistoryFilterOptions()`, `getRoutineMembershipBadgeKey()` (orchestrated by `useExerciseHistoryFilter`) |
| Text utilities | `textUtils.js` | `sanitizeFilename()` |

All these files live in `packages/shared/src/lib/` and are exported via `@gym/shared`.

### Archivos críticos: import/export de rutinas (JSON)

Dos archivos (no confundir): **`packages/shared/src/api/routineIOApi.js`** (export/import/duplicate, tocan BD; definen el esquema vía `ROUTINE_EXPORT_VERSION`, **actual: 10**) y **`packages/shared/src/lib/routineIO.js`** (prompts de IA + doc del formato `ROUTINE_JSON_FORMAT`/`ROUTINE_JSON_RULES` + `parseRoutineJson`, único parseo del JSON que pega o sube el usuario; puro, sin BD).

⚠️ **Emparejar por CLAVE ESTABLE** (`name_en` → `name_es` normalizado, vía `lib/exerciseMatch.js`), NUNCA por `name_es` solo. `importRoutine` debe seguir aceptando versiones antiguas del JSON.

**Detalle, rationale del emparejamiento y checklist de "cuando cambie el modelo de datos": ver `docs/routine-io.md`.**

### Example: Before and After

❌ **Before** - Logic embedded in component:
```jsx
// MonthlyCalendar.jsx
const calendarData = useMemo(() => {
  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const firstDay = new Date(year, month, 1)
  // ... 40 more lines of calendar logic
}, [currentDate, sessions])
```

✅ **After** - Logic in testable util:
```jsx
// MonthlyCalendar.jsx
import { generateCalendarDays } from '@gym/shared'

const calendarData = useMemo(
  () => generateCalendarDays(currentDate, sessions),
  [currentDate, sessions]
)
```

```js
// packages/shared/src/lib/calendarUtils.js
export function generateCalendarDays(currentDate, sessions) {
  // Pure logic, fully testable without React
}
```

### Creating New Components Checklist

1. [ ] Component file has single responsibility (UI only)
2. [ ] Business logic extracted to `packages/shared/src/lib/` utils
3. [ ] Utils are pure functions (no side effects)
4. [ ] Complex `useMemo`/`useCallback` calls util functions
5. [ ] Validation logic in `lib/validation.js`
6. [ ] Data transformations in appropriate util file
7. [ ] All user-facing strings use `t()` — no hardcoded Spanish/English
8. [ ] Translation keys added to both `es/*.json` and `en/*.json`

### Updating Existing Components Checklist

1. [ ] Identify embedded business logic (>5 lines in useMemo/handlers)
2. [ ] Extract to appropriate util file in `packages/shared/src/lib/`
3. [ ] Export from `packages/shared/src/index.js`
4. [ ] Import via `@gym/shared` and call from component
5. [ ] Verify component still works
6. [ ] Add tests for extracted util

### Utility Function Guidelines

1. **Pure functions** - Same input = same output, no side effects
2. **Single responsibility** - One function, one job
3. **Descriptive names** - `calculateEpley1RM` not `calc1RM`
4. **Handle edge cases** - null, undefined, empty arrays
5. **JSDoc comments** - Only for complex functions

```js
/**
 * Calculate estimated 1 rep max using Epley formula
 * @param {number} weight - Weight lifted
 * @param {number} reps - Repetitions performed
 * @returns {number} Estimated 1RM
 */
export function calculateEpley1RM(weight, reps) {
  if (!weight || !reps || reps <= 0) return 0
  if (reps === 1) return weight
  return Math.round(weight * (1 + reps / 30))
}
```

## Testing

### Test File Structure
```
packages/shared/src/lib/
├── dateUtils.js
├── dateUtils.test.js
├── workoutCalculations.js
├── workoutCalculations.test.js
└── ...

packages/shared/src/api/
├── routineApi.test.js
└── ...

packages/shared/src/hooks/
├── useRoutines.test.js
└── ...
```

### Running Tests
```bash
npm run check            # lint + tests (web + shared) + build (root; NO incluye e2e)
npm run test:shared      # run tests in packages/shared only
npm run test:run -w apps/web  # run web tests only
npm run lint             # lint all workspaces
npm run build            # verify build works
```

**Los e2e (Playwright) solo corren contra la Supabase LOCAL**, aquí y en CI (issue #55): `npm run test:e2e -w apps/web` empieza por `supabase db reset`, o sea que necesita Docker y el stack levantado (`npx supabase start` desde `apps/web`) y **reconstruye la BD local entera**. `scripts/assertLocalSupabase.js` (hook `pretest:e2e`, y también importado por `playwright.config.js`) aborta si `VITE_SUPABASE_URL` no es `127.0.0.1`/`localhost`: los specs escriben datos de verdad y nadie los limpia después. Sin el reset la suite empieza a fallar sola a la tercera ejecución seguida (los datos se acumulan y las rutinas creadas rompen locators de `createRoutine.spec.js`). ⚠️ **`test:e2e:ui` NO resetea**, a propósito: en el UI Mode relanzas a mano dentro de una ventana que sigue viva, así que un reset solo limpiaría la primera pasada, y encima se llevaría el estado del fallo que estás investigando. Si iterando empieza a fallar solo, lanza `npx supabase db reset` a mano. La configuración local va en un `.env.local` (no versionado), que gana sobre `.env` por la precedencia de Vite — replicada en `scripts/loadEnv.js` para que el guard y los setups vean lo mismo que el dev server. Mientras exista, todo lo que pasa por Vite apunta a la local: `dev`, `build`, `preview` y los tests unitarios (los deploys no: el build de prod sale de un checkout limpio en `deploy.yml` y de las variables de `vercel pull`, y ahí el archivo no existe). Valores exactos en `apps/web/.env.example`; rationale en `docs/DECISIONS.md`.

⚠️ **El stack local es POR WORKTREE, no compartido** (issue #63): `supabase/config.toml` interpola `GYM_SUPABASE_PROJECT_ID` y los 4 puertos activos desde el `.env`/`.env.local` de `apps/web`, que la CLI lee igual que Vite. **Son obligatorias**: un `env()` de puerto sin definir no cae a un default, revienta con `ProjectConfigParseError` y la CLI no arranca — copia `.env.example` antes del primer `supabase start`. Cada worktree lleva su propio bloque (convenio: sumar N*10 a cada puerto) porque `db reset` reconstruye la BD entera: con un id compartido, resetear desde una lane se llevaba por delante el trabajo de las otras.
