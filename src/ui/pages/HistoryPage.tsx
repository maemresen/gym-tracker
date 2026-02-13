import { useState, useEffect, useCallback } from 'react';
import type { StorageAdapter } from '../../storage/storage-adapter';
import type { WorkoutDay, Exercise } from '../../models/types';
import { createStorageAdapter } from '../../storage/storage-factory';
import { HistoryService } from '../../history/history-service';
import type { WorkoutLogWithSets } from '../../history/history-service';
import styles from './HistoryPage.module.css';

/** Group sets by exerciseId, preserving order of first appearance. */
function groupSetsByExercise(log: WorkoutLogWithSets) {
  const groups: { exerciseId: string; exerciseName: string; sets: WorkoutLogWithSets['sets'] }[] = [];
  const map = new Map<string, (typeof groups)[number]>();

  for (const set of log.sets) {
    let group = map.get(set.exerciseId);
    if (!group) {
      group = { exerciseId: set.exerciseId, exerciseName: '', sets: [] };
      map.set(set.exerciseId, group);
      groups.push(group);
    }
    group.sets.push(set);
  }

  return groups;
}

function formatDate(date: Date): string {
  const d = new Date(date);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function HistoryPage() {
  const [storage, setStorage] = useState<StorageAdapter | null>(null);
  const [historyService, setHistoryService] = useState<HistoryService | null>(null);
  const [logs, setLogs] = useState<WorkoutLogWithSets[]>([]);
  const [workoutDays, setWorkoutDays] = useState<WorkoutDay[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [dayFilter, setDayFilter] = useState('');
  const [exerciseFilter, setExerciseFilter] = useState('');

  // Expanded exercises: key = `${logId}-${exerciseId}`
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Initialize storage
  useEffect(() => {
    let cancelled = false;
    createStorageAdapter().then((adapter) => {
      if (cancelled) return;
      setStorage(adapter);
      setHistoryService(new HistoryService(adapter));
    });
    return () => { cancelled = true; };
  }, []);

  // Load filter options (workout days + exercises)
  useEffect(() => {
    if (!storage) return;
    let cancelled = false;
    (async () => {
      const [days, exs] = await Promise.all([
        storage.getWorkoutDays(),
        storage.getExercises(),
      ]);
      if (!cancelled) {
        setWorkoutDays(days);
        setExercises(exs);
      }
    })();
    return () => { cancelled = true; };
  }, [storage]);

  // Load history whenever filters or service change
  const loadHistory = useCallback(async () => {
    if (!historyService) return;
    setLoading(true);
    try {
      let result: WorkoutLogWithSets[];
      if (dayFilter && exerciseFilter) {
        // Apply both filters: get by day, then client-filter by exercise
        result = await historyService.filterByWorkoutDay(dayFilter);
        result = result.filter((log) =>
          log.sets.some((s) => s.exerciseId === exerciseFilter)
        );
      } else if (dayFilter) {
        result = await historyService.filterByWorkoutDay(dayFilter);
      } else if (exerciseFilter) {
        result = await historyService.filterByExercise(exerciseFilter);
      } else {
        result = await historyService.getHistory();
      }
      setLogs(result);
    } finally {
      setLoading(false);
    }
  }, [historyService, dayFilter, exerciseFilter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Build exercise name lookup
  const exerciseNameMap = new Map(exercises.map((e) => [e.id, e.name]));

  const toggleExpand = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>History</h1>

      {/* Filters */}
      <div className={styles.filters}>
        <select
          className={styles.filterSelect}
          value={dayFilter}
          onChange={(e) => setDayFilter(e.target.value)}
          aria-label="Filter by workout day"
        >
          <option value="">All Days</option>
          {workoutDays.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>

        <select
          className={styles.filterSelect}
          value={exerciseFilter}
          onChange={(e) => setExerciseFilter(e.target.value)}
          aria-label="Filter by exercise"
        >
          <option value="">All Exercises</option>
          {exercises.map((ex) => (
            <option key={ex.id} value={ex.id}>{ex.name}</option>
          ))}
        </select>
      </div>

      {/* Loading */}
      {loading && (
        <p className={styles.loadingState}>Loading history…</p>
      )}

      {/* Empty state */}
      {!loading && logs.length === 0 && (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon} aria-hidden="true">📊</div>
          <p className={styles.emptyText}>
            {dayFilter || exerciseFilter
              ? 'No workouts match the selected filters.'
              : 'No workout history yet. Start a workout to see your progress here!'}
          </p>
        </div>
      )}

      {/* Log list */}
      {!loading && logs.length > 0 && (
        <div className={styles.logList}>
          {logs.map((log) => {
            const groups = groupSetsByExercise(log);
            // Resolve exercise names
            for (const g of groups) {
              g.exerciseName = exerciseNameMap.get(g.exerciseId) ?? 'Unknown Exercise';
            }

            return (
              <div key={log.id} className={styles.logCard}>
                <div className={styles.logHeader}>
                  <span className={styles.logDate}>{formatDate(log.date)}</span>
                  <span className={styles.logDay}>{log.workoutDayName}</span>
                </div>

                {groups.map((group) => {
                  const key = `${log.id}-${group.exerciseId}`;
                  const isOpen = expanded.has(key);

                  return (
                    <div key={key} className={styles.exerciseGroup}>
                      <button
                        className={styles.exerciseToggle}
                        onClick={() => toggleExpand(key)}
                        aria-expanded={isOpen}
                        aria-label={`${group.exerciseName}, ${group.sets.length} sets`}
                      >
                        <span className={isOpen ? styles.exerciseArrowOpen : styles.exerciseArrow}>
                          ▶
                        </span>
                        <span className={styles.exerciseName}>{group.exerciseName}</span>
                        <span className={styles.exerciseSetCount}>
                          {group.sets.length} {group.sets.length === 1 ? 'set' : 'sets'}
                        </span>
                      </button>

                      {isOpen && (
                        <table className={styles.setsTable}>
                          <thead>
                            <tr>
                              <th>Set</th>
                              <th>Weight</th>
                              <th>Reps</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.sets.map((set) => (
                              <>
                                <tr key={set.id}>
                                  <td>{set.setNumber}</td>
                                  <td>{set.weightLevel}</td>
                                  <td>{set.reps}</td>
                                </tr>
                                {set.notes && (
                                  <tr key={`${set.id}-note`} className={styles.noteRow}>
                                    <td colSpan={3}>
                                      <span className={styles.noteText}>📝 {set.notes}</span>
                                    </td>
                                  </tr>
                                )}
                              </>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
