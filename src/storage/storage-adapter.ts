import type { WorkoutDay, Exercise, ExerciseDayAssociation, WorkoutLog, WorkoutSet, WorkoutLogFilter } from '../models/types';
import type { ExportData, ImportResult } from '../models/export-schema';

export interface StorageAdapter {
  // Workout Days
  getWorkoutDays(): Promise<WorkoutDay[]>;
  addWorkoutDay(name: string): Promise<WorkoutDay>;
  updateWorkoutDay(id: string, name: string): Promise<void>;
  deleteWorkoutDay(id: string): Promise<void>;

  // Exercises
  getExercises(): Promise<Exercise[]>;
  addExercise(exercise: Omit<Exercise, 'id'>): Promise<Exercise>;

  // Exercise-Day Associations
  getAssociationsForDay(workoutDayId: string): Promise<ExerciseDayAssociation[]>;
  upsertAssociation(exerciseId: string, workoutDayId: string): Promise<ExerciseDayAssociation>;

  // Workout Logs
  addWorkoutLog(log: Omit<WorkoutLog, 'id'>): Promise<WorkoutLog>;
  getWorkoutLogs(filter?: WorkoutLogFilter): Promise<WorkoutLog[]>;
  getLatestLogForExercise(exerciseId: string): Promise<WorkoutLog | null>;
  updateWorkoutLog(id: string, data: Partial<WorkoutLog>): Promise<void>;

  // Sets
  addSet(set: Omit<WorkoutSet, 'id'>): Promise<WorkoutSet>;
  updateSet(id: string, data: Partial<WorkoutSet>): Promise<void>;
  deleteSet(id: string): Promise<void>;
  getSetsForLog(logId: string): Promise<WorkoutSet[]>;

  // Bulk operations (for import/export)
  exportAll(): Promise<ExportData>;
  importAll(data: ExportData, mergeStrategy: 'merge' | 'replace'): Promise<ImportResult>;

  // Storage health
  getStorageUsage(): Promise<{ used: number; quota: number }>;
}
