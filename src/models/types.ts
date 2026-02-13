export interface WorkoutDay {
  id: string;          // UUID
  name: string;        // User-defined name, unique
  createdAt: Date;
  updatedAt: Date;
}

export interface Exercise {
  id: string;          // UUID
  name: string;        // Exercise name
  isCustom: boolean;   // Whether user-created
  createdAt: Date;
}

export interface ExerciseDayAssociation {
  id: string;          // UUID
  exerciseId: string;  // FK to Exercise
  workoutDayId: string; // FK to WorkoutDay
  frequency: number;   // Times this exercise was done on this day
  lastUsedAt: Date;
}

export interface WorkoutLog {
  id: string;          // UUID
  workoutDayId: string; // FK to WorkoutDay
  date: Date;          // Workout date
  createdAt: Date;
  completedAt?: Date;
}

export interface WorkoutSet {
  id: string;          // UUID
  workoutLogId: string; // FK to WorkoutLog
  exerciseId: string;  // FK to Exercise
  setNumber: number;   // 1-based set index
  weightLevel: number; // Must be > 0
  reps: number;        // Must be > 0
  notes?: string;      // Optional notes
  createdAt: Date;
  updatedAt: Date;
}

export interface SetInput {
  exerciseId: string;
  weightLevel: number;
  reps: number;
  setNumber: number;
  notes?: string;
}

export interface WorkoutLogFilter {
  workoutDayId?: string;
  exerciseId?: string;
  startDate?: Date;
  endDate?: Date;
}
