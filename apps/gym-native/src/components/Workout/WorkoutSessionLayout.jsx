import { useState, useMemo } from 'react'
import { View, Text, Pressable, KeyboardAvoidingView, Platform } from 'react-native'
import Animated, { useAnimatedRef } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { Plus, ArrowRightLeft, X, Flag, ChevronDown } from 'lucide-react-native'
import {
  useCompleteSet, useUncompleteSet, useEndSession, useAbandonSessionFlow,
  useSessionExercises, useAddSessionExerciseFlow,
  useReplaceSessionExercise, useSessionExerciseReorder, useWakeLock,
} from '../../hooks/useWorkout'
import { LoadingSpinner, Button, ConfirmModal, PageHeader } from '../ui'
import RestTimer from './RestTimer'
import AbandonSessionModal from './AbandonSessionModal'
import SessionLoadError from './SessionLoadError'
import BlockExerciseList from './BlockExerciseList'
import EndSessionModal from './EndSessionModal'
import ExerciseProgressBar from './ExerciseProgressBar'
import GymSelector from './GymSelector'
import { AddExerciseModal } from '../Routine'
import WeightConverterModal from './WeightConverterModal'
import PRNotification from './PRNotification'
import useWorkoutStore from '../../stores/workoutStore'
import { calculateExerciseLevelProgress, getExerciseName, getExistingSupersetIds, getNextSupersetId, mergeBlockOrder, transformSessionExercises, useSessionPRDetection, useSessionTimer, ExpandedExerciseProvider, buildWorkoutSummaryFromEndSession, useLastSetAt, useUserExerciseDistanceUnits, useSessionWeightUnitByExercise, useSelectedGym, useChangeSessionGym, getGymDisplayName, describeEndSessionError } from '@gym/shared'
import { usePreference } from '../../hooks/usePreferences'
import { PRProvider } from './PRContext'
import { useStableHandlers } from '../../hooks/useStableHandlers'
import { navigationRef } from '../../navigation/navigationRef'
import { colors, design } from '../../lib/styles'

export default function WorkoutSessionLayout({ title }) {
  const { t } = useTranslation()
  const sessionId = useWorkoutStore(state => state.sessionId)
  const startRestTimer = useWorkoutStore(state => state.startRestTimer)
  const completedSets = useWorkoutStore(state => state.completedSets)
  const exerciseSetCounts = useWorkoutStore(state => state.exerciseSetCounts)
  const sessionGymId = useWorkoutStore(state => state.gymId)

  const { gyms, hasMultiple } = useSelectedGym()
  const { changeGym } = useChangeSessionGym()
  const [showGymSelector, setShowGymSelector] = useState(false)

  useWakeLock()

  const hasCompletedSets = Object.keys(completedSets).length > 0
  const { data: sessionExercises, isLoading, error, refetch } = useSessionExercises(sessionId)

  const [showEndModal, setShowEndModal] = useState(false)
  const [showConverter, setShowConverter] = useState(false)

  const completeSetMutation = useCompleteSet()
  const uncompleteSetMutation = useUncompleteSet()
  const { prSets, prNotification, dismissPR } = useSessionPRDetection()
  const { value: weightUnit } = usePreference('weight_unit')
  const { data: distanceUnitByExerciseId } = useUserExerciseDistanceUnits()
  const weightUnitByExerciseId = useSessionWeightUnitByExercise(sessionExercises)
  const { lastSetAt, isResolved: isLastSetResolved } = useLastSetAt({ enabled: showEndModal })
  const endSessionMutation = useEndSession({
    onSuccess: ({ session, detectedPRs }) => {
      if (!navigationRef.isReady()) return
      const completedSetsSnapshot = useWorkoutStore.getState().completedSets
      const summaryData = buildWorkoutSummaryFromEndSession(
        session,
        detectedPRs,
        completedSetsSnapshot,
        sessionExercises,
        { weightUnit, weightUnitByExerciseId, distanceUnitByExerciseId },
      )
      navigationRef.reset({
        index: 1,
        routes: [
          { name: 'MainTabs', state: { routes: [{ name: 'Home' }] } },
          { name: 'WorkoutSummary', params: { summaryData } },
        ],
      })
    },
  })
  const abandonFlow = useAbandonSessionFlow()
  const addFlow = useAddSessionExerciseFlow()
  const addFailedMessage = addFlow.isFailed ? t('workout:exercise.addFailed') : null
  const replaceSessionExerciseMutation = useReplaceSessionExercise()

  const { exercisesByBlock, flatExercises } = useMemo(
    () => transformSessionExercises(sessionExercises),
    [sessionExercises],
  )

  const existingSupersets = useMemo(
    () => getExistingSupersetIds(sessionExercises || []),
    [sessionExercises],
  )
  const reorderFlow = useSessionExerciseReorder(flatExercises)

  const progress = useMemo(
    () => calculateExerciseLevelProgress(flatExercises, completedSets, exerciseSetCounts),
    [flatExercises, completedSets, exerciseSetCounts],
  )

  const firstExerciseKey = useMemo(() => {
    const first = flatExercises.find(e => !e.isWarmup)
    return first ? (first.sessionExerciseId || first.id) : null
  }, [flatExercises])

  const { formatted: elapsedTime } = useSessionTimer()
  // `DraggableList` auto-scrolls (and keeps the dragged row under the finger) with `scrollTo` from
  // the UI thread, which needs an `Animated.ScrollView` behind a `useAnimatedRef`: on a plain
  // `ScrollView` it silently does nothing.
  const scrollRef = useAnimatedRef()

  const handlers = useStableHandlers({
    onCompleteSet: (setData, descansoSeg, context) => {
      if (descansoSeg && descansoSeg > 0) {
        startRestTimer(descansoSeg, context)
      }
      // El PR (trofeo + toast) se detecta de forma derivada al cambiar completedSets.
      completeSetMutation.mutate(setData)
    },
    onUncompleteSet: (setData) => {
      uncompleteSetMutation.mutate(setData)
      // El trofeo se recalcula solo al desaparecer la serie de completedSets (prSets derivado).
    },
    onReplace: (sessionExerciseId, newExercise, applyToRoutine) => {
      replaceSessionExerciseMutation.mutate({ sessionExerciseId, newExercise, applyToRoutine })
    },
    onReorderBlock: (isWarmup, blockItems) => {
      reorderFlow.submit(mergeBlockOrder(flatExercises, isWarmup, blockItems))
    },
  })

  const handleBack = () => useWorkoutStore.getState().hideWorkout()

  if (!sessionId) return null

  if (isLoading && !sessionExercises) return <LoadingSpinner />
  // A failed background refetch keeps its data: the workout already on screen stays there.
  if (error && !sessionExercises) {
    return (
      <SessionLoadError
        title={title}
        onBack={handleBack}
        onRetry={() => refetch()}
        abandon={abandonFlow}
      />
    )
  }

  // Sets still unsaved (network) or rejected by the server get their own message (issue #179).
  const endSessionError = describeEndSessionError(endSessionMutation.isError ? endSessionMutation.error : null)

  const handleConfirmEnd = ({ overallFeeling, notes, completedAt, discardUnsavedSets }) => {
    endSessionMutation.mutate({ overallFeeling, notes, completedAt, discardUnsavedSets })
  }

  const handleEndWorkout = () => {
    // Not in an effect: `useMutation` returns a new object every render, so the effect would reset
    // on every render. It cannot be pending here: the modal cannot close while pending.
    endSessionMutation.reset()
    setShowEndModal(true)
  }

  const hasExercises = flatExercises.length > 0

  // Cambio de gym optimista (ver useChangeSessionGym): si la unidad cambia en el gym destino,
  // convierte los pesos ya registrados en local al instante y avisa por toast; persiste en 2º plano.
  const handleSelectGym = (newGymId) => {
    const gym = gyms.find(g => String(g.id) === String(newGymId))
    changeGym(newGymId, gym ? getGymDisplayName(gym, t('common:gym.defaultName')) : undefined)
  }

  const currentGym = gyms.find(g => String(g.id) === String(sessionGymId))
  const currentGymName = currentGym ? getGymDisplayName(currentGym, t('common:gym.defaultName')) : null

  return (
    <SafeAreaView className="flex-1 bg-surface" edges={['top']}>
      <RestTimer />
      <PRNotification notification={prNotification} onDismiss={dismissPR} />

      <PageHeader
        title={title}
        onBack={handleBack}
        menuItems={[
          { icon: ArrowRightLeft, label: t('workout:set.weightConverter'), onClick: () => setShowConverter(true) },
          { icon: X, label: t('workout:session.abandon'), onClick: abandonFlow.open, danger: true },
        ]}
      />

      <View className="px-4">
        <ExerciseProgressBar
          setsCompleted={progress.setsCompleted}
          setsTotal={progress.setsTotal}
          segments={progress.segments}
          elapsedTime={elapsedTime}
          gymSlot={hasMultiple && currentGymName ? (
            // The Pressable is the 44pt box (touch target); the pill inside keeps its size.
            <Pressable
              onPress={() => setShowGymSelector(true)}
              accessibilityRole="button"
              className="active:opacity-80"
              style={{ minHeight: design.minTouchTarget, justifyContent: 'center', maxWidth: 180 }}
            >
              <View
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 4,
                  paddingLeft: 8, paddingRight: 6, paddingVertical: 2,
                  borderRadius: 999, backgroundColor: colors.bgTertiary,
                  borderWidth: 1, borderColor: colors.border,
                }}
              >
                <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>{t('common:gym.label')}:</Text>
                <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', flexShrink: 1 }}>{currentGymName}</Text>
                <ChevronDown size={12} color={colors.textMuted} />
              </View>
            </Pressable>
          ) : null}
        />
      </View>

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <PRProvider value={prSets}>
        <ExpandedExerciseProvider defaultKey={firstExerciseKey}>
        {/* `style`, not `className`: NativeWind drops `className` on `Animated.*` without a warning. */}
        <Animated.ScrollView ref={scrollRef} style={{ flex: 1, paddingHorizontal: 16 }} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {!hasExercises ? (
            <View className="items-center py-12 px-4">
              <Text className="text-secondary text-sm mb-6">
                {t('workout:addExercise.noExercises')}
              </Text>
              <Button onPress={addFlow.openModal}>{t('workout:addExercise.toSession')}</Button>
            </View>
          ) : (
            <>
              <BlockExerciseList
                exercisesByBlock={exercisesByBlock}
                onCompleteSet={handlers.onCompleteSet}
                onUncompleteSet={handlers.onUncompleteSet}
                onReplace={handlers.onReplace}
                flatExercises={flatExercises}
                onReorderBlock={handlers.onReorderBlock}
                scrollRef={scrollRef}
                isReordering={reorderFlow.isPending}
                existingSupersets={existingSupersets}
                newSupersetGroup={getNextSupersetId(existingSupersets)}
              />
              <Pressable onPress={addFlow.openModal}
                style={{
                  flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                  paddingVertical: 14, borderRadius: 12, marginTop: 24,
                  borderWidth: 1, borderColor: colors.border, backgroundColor: 'transparent',
                }}>
                <Plus size={18} color={colors.textLight} />
                <Text style={{ color: colors.textLight, fontSize: 15, fontWeight: '600' }}>
                  {t('workout:addExercise.toSession')}
                </Text>
              </Pressable>
            </>
          )}
          <Pressable onPress={handleEndWorkout}
            disabled={endSessionMutation.isPending || !hasCompletedSets}
            style={{
              flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
              paddingVertical: 14, borderRadius: 12, marginTop: 24,
              borderWidth: 1, borderColor: colors.success, backgroundColor: 'transparent',
              opacity: (endSessionMutation.isPending || !hasCompletedSets) ? 0.4 : 1,
            }}>
            <Flag size={18} color={colors.success} />
            <Text style={{ color: colors.success, fontSize: 15, fontWeight: '600' }}>
              {endSessionMutation.isPending ? t('common:buttons.loading') : t('workout:session.finishWorkout')}
            </Text>
          </Pressable>
        </Animated.ScrollView>
        </ExpandedExerciseProvider>
        </PRProvider>
      </KeyboardAvoidingView>

      <AbandonSessionModal abandon={abandonFlow} />

      <AddExerciseModal
        isOpen={addFlow.isModalOpen}
        onClose={addFlow.closeModal}
        onSubmit={addFlow.submitModal}
        isPending={addFlow.isPending}
        saveStatus
        error={addFailedMessage}
        onBackToPicker={addFlow.backToPicker}
        mode="session"
        existingSupersets={existingSupersets}
      />

      <ConfirmModal
        isOpen={!!addFlow.pendingAdd}
        title={t('workout:exercise.addScopeTitle')}
        message={t('workout:exercise.addScopeMessage', { name: getExerciseName(addFlow.pendingAdd?.exercise) })}
        cancelText={t('workout:exercise.addOnlyToday')}
        confirmText={t('workout:exercise.addAlsoRoutine')}
        variant="primary"
        onCancel={() => addFlow.chooseScope(false)}
        onConfirm={() => addFlow.chooseScope(true)}
        onDismiss={addFlow.dismissScope}
        isLoading={addFlow.isPending}
        loadingButton={addFlow.attempt?.addToRoutine ? 'confirm' : 'cancel'}
        saveStatus
        error={addFailedMessage}
        dismissibleWhileLoading
      />

      <ConfirmModal
        isOpen={reorderFlow.isAskingScope}
        title={t('workout:exercise.supersetScopeTitle')}
        message={t('workout:exercise.supersetScopeMessage')}
        cancelText={t('workout:exercise.supersetOnlyToday')}
        confirmText={t('workout:exercise.supersetAlsoRoutine')}
        variant="primary"
        onCancel={() => reorderFlow.chooseScope(false)}
        onConfirm={() => reorderFlow.chooseScope(true)}
        onDismiss={reorderFlow.dismissScope}
      />

      <EndSessionModal
        isOpen={showEndModal}
        onClose={() => setShowEndModal(false)}
        onConfirm={handleConfirmEnd}
        isPending={endSessionMutation.isPending}
        error={endSessionError ? t(endSessionError.key, endSessionError.params) : null}
        discardableSetsCount={endSessionError?.discardableSetsCount ?? 0}
        setsPending={progress.setsPending}
        lastSetAt={lastSetAt}
        isLastSetResolved={isLastSetResolved}
      />

      <WeightConverterModal
        isOpen={showConverter}
        onClose={() => setShowConverter(false)}
      />

      <GymSelector
        isOpen={showGymSelector}
        onClose={() => setShowGymSelector(false)}
        selectedGymId={sessionGymId}
        onSelect={handleSelectGym}
      />
    </SafeAreaView>
  )
}
