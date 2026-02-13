import type {
  WorkoutDay,
  Exercise,
  ExerciseDayAssociation,
  WorkoutLog,
  WorkoutSet,
} from './types';

export const SCHEMA_VERSION = '1.0.0';

export interface ExportData {
  schemaVersion: string;  // e.g., "1.0.0"
  exportedAt: string;     // ISO 8601 timestamp
  data: {
    workoutDays: WorkoutDay[];
    exercises: Exercise[];
    exerciseDayAssociations: ExerciseDayAssociation[];
    workoutLogs: WorkoutLog[];
    workoutSets: WorkoutSet[];
  };
}

export interface ImportResult {
  success: boolean;
  recordsImported: number;
  duplicatesSkipped: number;
  errors: string[];
}

export interface ValidationResult {
  valid: boolean;
  schemaVersion: string | null;
  errors: string[];
}
