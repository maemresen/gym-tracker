import type { StorageAdapter } from '../storage/storage-adapter';
import type { WorkoutLog, WorkoutSet, WorkoutLogFilter } from '../models/types';

export interface WorkoutLogWithSets extends WorkoutLog {
  sets: WorkoutSet[];
  workoutDayName: string;
}

export class HistoryService {
  constructor(private storage: StorageAdapter) {}

  async getHistory(filter?: WorkoutLogFilter): Promise<WorkoutLogWithSets[]> {
    const logs = await this.storage.getWorkoutLogs(filter);

    // Sort by date descending (most recent first)
    logs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Build a map of workout day id -> name
    const workoutDays = await this.storage.getWorkoutDays();
    const dayNameMap = new Map(workoutDays.map((d) => [d.id, d.name]));

    // Enrich each log with its sets and workout day name
    const enriched: WorkoutLogWithSets[] = await Promise.all(
      logs.map(async (log) => {
        const sets = await this.storage.getSetsForLog(log.id);
        return {
          ...log,
          sets,
          workoutDayName: dayNameMap.get(log.workoutDayId) ?? 'Unknown',
        };
      })
    );

    return enriched;
  }

  async filterByWorkoutDay(workoutDayId: string): Promise<WorkoutLogWithSets[]> {
    return this.getHistory({ workoutDayId });
  }

  async filterByExercise(exerciseId: string): Promise<WorkoutLogWithSets[]> {
    return this.getHistory({ exerciseId });
  }
}
