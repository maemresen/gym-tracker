import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import type { Exercise, WorkoutLog } from '../../models/types';
import type { StorageAdapter } from '../../storage/storage-adapter';
import { createStorageAdapter } from '../../storage/storage-factory';
import { WorkoutService } from '../../workout/workout-service';
import ExercisePicker from '../components/ExercisePicker';
import SuggestionCard from '../components/SuggestionCard';
import SetLogger from '../components/SetLogger';
import styles from './ActiveWorkoutPage.module.css';

type PageView = 'picker' | 'exercise';

export default function ActiveWorkoutPage() {
  const { dayId } = useParams<{ dayId: string }>();
  const navigate = useNavigate();

  const [storage, setStorage] = useState<StorageAdapter | null>(null);
  const [workoutLog, setWorkoutLog] = useState<WorkoutLog | null>(null);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [view, setView] = useState<PageView>('picker');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Track the workout log id for cleanup on unmount
  const logIdRef = useRef<string | null>(null);
  const serviceRef = useRef<WorkoutService | null>(null);
  const initRef = useRef(false);

  // Initialize storage and start workout on mount
  useEffect(() => {
    if (!dayId || initRef.current) return;
    initRef.current = true;

    let cancelled = false;

    (async () => {
      try {
        const adapter = await createStorageAdapter();
        if (cancelled) return;
        setStorage(adapter);

        const svc = new WorkoutService(adapter);
        serviceRef.current = svc;

        const log = await svc.startWorkout(dayId);
        if (cancelled) return;

        logIdRef.current = log.id;
        setWorkoutLog(log);
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to start workout';
          setError(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      initRef.current = false;
    };
  }, [dayId]);

  // Complete workout on unmount
  useEffect(() => {
    return () => {
      const logId = logIdRef.current;
      const svc = serviceRef.current;
      if (logId && svc) {
        svc.completeWorkout(logId).catch(() => {
          // Best-effort completion — storage may already be closed
        });
      }
    };
  }, []);

  const handleSelectExercise = useCallback((exercise: Exercise) => {
    setSelectedExercise(exercise);
    setView('exercise');
  }, []);

  const handleBackToPicker = useCallback(() => {
    setSelectedExercise(null);
    setView('picker');
  }, []);

  const handleFinishWorkout = useCallback(async () => {
    const logId = logIdRef.current;
    const svc = serviceRef.current;
    if (logId && svc) {
      await svc.completeWorkout(logId);
      // Clear ref so unmount cleanup doesn't double-complete
      logIdRef.current = null;
    }
    navigate('/workout-days');
  }, [navigate]);

  // Loading state
  if (loading) {
    return (
      <div className={styles.page}>
        <p className={styles.loadingState}>Starting workout…</p>
      </div>
    );
  }

  // Error state
  if (error || !storage || !workoutLog || !dayId) {
    return (
      <div className={styles.page}>
        <div className={styles.errorState}>
          <p className={styles.errorText}>{error || 'Something went wrong.'}</p>
          <Link to="/workout-days" className={styles.errorBackBtn}>
            Back to Workouts
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        {view === 'exercise' && (
          <button
            className={styles.backBtn}
            onClick={handleBackToPicker}
            aria-label="Back to exercise list"
          >
            ←
          </button>
        )}
        <h1 className={styles.title}>
          {view === 'picker' ? 'Choose Exercise' : 'Log Sets'}
        </h1>
      </div>

      {view === 'picker' && (
        <div className={styles.section}>
          <ExercisePicker
            workoutDayId={dayId}
            storage={storage}
            onSelectExercise={handleSelectExercise}
          />
        </div>
      )}

      {view === 'exercise' && selectedExercise && (
        <>
          <div className={styles.exerciseHeader}>
            <span className={styles.exerciseName}>{selectedExercise.name}</span>
            <button
              className={styles.changeBtn}
              onClick={handleBackToPicker}
            >
              Change
            </button>
          </div>

          <div className={styles.section}>
            <p className={styles.sectionTitle}>Suggestions</p>
            <SuggestionCard
              exerciseId={selectedExercise.id}
              storage={storage}
            />
          </div>

          <div className={styles.section}>
            <SetLogger
              workoutLogId={workoutLog.id}
              exerciseId={selectedExercise.id}
              exerciseName={selectedExercise.name}
              storage={storage}
            />
          </div>
        </>
      )}

      <button
        className={styles.finishBtn}
        onClick={handleFinishWorkout}
      >
        Finish Workout
      </button>
    </div>
  );
}
