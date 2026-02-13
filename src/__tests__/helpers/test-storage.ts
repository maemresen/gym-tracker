import { v4 as uuidv4 } from 'uuid';
import type {
  WorkoutDay,
  Exercise,
  ExerciseDayAssociation,
  WorkoutLog,
  WorkoutSet,
  WorkoutLogFilter,
} from '../../models/types';
import type { ExportData, ImportResult } from '../../models/export-schema';
import { SCHEMA_VERSION } from '../../models/export-schema';
import type { StorageAdapter } from '../../storage/storage-adapter';

export class InMemoryStorageAdapter implements StorageAdapter {
  private workoutDays: WorkoutDay[] = [];
  private exercises: Exercise[] = [];
  private exerciseDayAssociations: ExerciseDayAssociation[] = [];
  private workoutLogs: WorkoutLog[] = [];
  private workoutSets: WorkoutSet[] = [];

  // --- Workout Days ---

  async getWorkoutDays(): Promise<WorkoutDay[]> {
    return [...this.workoutDays].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }

  async addWorkoutDay(name: string): Promise<WorkoutDay> {
    if (this.workoutDays.some((d) => d.name === name)) {
      throw new Error(`Workout day "${name}" already exists`);
    }
    const now = new Date();
    const day: WorkoutDay = { id: uuidv4(), name, createdAt: now, updatedAt: now };
    this.workoutDays.push(day);
    return { ...day };
  }

  async updateWorkoutDay(id: string, name: string): Promise<void> {
    if (this.workoutDays.some((d) => d.name === name && d.id !== id)) {
      throw new Error(`Workout day "${name}" already exists`);
    }
    const idx = this.workoutDays.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error(`Workout day with id "${id}" not found`);
    this.workoutDays[idx] = { ...this.workoutDays[idx], name, updatedAt: new Date() };
  }

  async deleteWorkoutDay(id: string): Promise<void> {
    this.workoutDays = this.workoutDays.filter((d) => d.id !== id);
  }

  // --- Exercises ---

  async getExercises(): Promise<Exercise[]> {
    return [...this.exercises];
  }

  async addExercise(exercise: Omit<Exercise, 'id'>): Promise<Exercise> {
    const newExercise: Exercise = { id: uuidv4(), ...exercise };
    this.exercises.push(newExercise);
    return { ...newExercise };
  }

  // --- Exercise-Day Associations ---

  async getAssociationsForDay(workoutDayId: string): Promise<ExerciseDayAssociation[]> {
    return this.exerciseDayAssociations
      .filter((a) => a.workoutDayId === workoutDayId)
      .map((a) => ({ ...a }));
  }

  async upsertAssociation(exerciseId: string, workoutDayId: string): Promise<ExerciseDayAssociation> {
    const existing = this.exerciseDayAssociations.find(
      (a) => a.exerciseId === exerciseId && a.workoutDayId === workoutDayId
    );

    if (existing) {
      existing.frequency += 1;
      existing.lastUsedAt = new Date();
      return { ...existing };
    }

    const association: ExerciseDayAssociation = {
      id: uuidv4(),
      exerciseId,
      workoutDayId,
      frequency: 1,
      lastUsedAt: new Date(),
    };
    this.exerciseDayAssociations.push(association);
    return { ...association };
  }

  // --- Workout Logs ---

  async addWorkoutLog(log: Omit<WorkoutLog, 'id'>): Promise<WorkoutLog> {
    const newLog: WorkoutLog = { id: uuidv4(), ...log };
    this.workoutLogs.push(newLog);
    return { ...newLog };
  }

  async getWorkoutLogs(filter?: WorkoutLogFilter): Promise<WorkoutLog[]> {
    let logs = [...this.workoutLogs];

    if (filter?.workoutDayId) {
      logs = logs.filter((l) => l.workoutDayId === filter.workoutDayId);
    }

    if (filter?.startDate) {
      const start = filter.startDate.getTime();
      logs = logs.filter((l) => new Date(l.date).getTime() >= start);
    }

    if (filter?.endDate) {
      const end = filter.endDate.getTime();
      logs = logs.filter((l) => new Date(l.date).getTime() <= end);
    }

    if (filter?.exerciseId) {
      const logIdsWithExercise = new Set(
        this.workoutSets
          .filter((s) => s.exerciseId === filter.exerciseId)
          .map((s) => s.workoutLogId)
      );
      logs = logs.filter((l) => logIdsWithExercise.has(l.id));
    }

    return logs;
  }

  async getLatestLogForExercise(exerciseId: string): Promise<WorkoutLog | null> {
    const logIds = [
      ...new Set(
        this.workoutSets
          .filter((s) => s.exerciseId === exerciseId)
          .map((s) => s.workoutLogId)
      ),
    ];

    if (logIds.length === 0) return null;

    const matchingLogs = this.workoutLogs.filter((l) => logIds.includes(l.id));
    if (matchingLogs.length === 0) return null;

    matchingLogs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return { ...matchingLogs[0] };
  }

  async updateWorkoutLog(id: string, data: Partial<WorkoutLog>): Promise<void> {
    const idx = this.workoutLogs.findIndex((l) => l.id === id);
    if (idx !== -1) {
      this.workoutLogs[idx] = { ...this.workoutLogs[idx], ...data };
    }
  }

  // --- Sets ---

  async addSet(set: Omit<WorkoutSet, 'id'>): Promise<WorkoutSet> {
    const newSet: WorkoutSet = { id: uuidv4(), ...set };
    this.workoutSets.push(newSet);
    return { ...newSet };
  }

  async updateSet(id: string, data: Partial<WorkoutSet>): Promise<void> {
    const idx = this.workoutSets.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.workoutSets[idx] = { ...this.workoutSets[idx], ...data };
    }
  }

  async deleteSet(id: string): Promise<void> {
    this.workoutSets = this.workoutSets.filter((s) => s.id !== id);
  }

  async getSetsForLog(logId: string): Promise<WorkoutSet[]> {
    return this.workoutSets
      .filter((s) => s.workoutLogId === logId)
      .map((s) => ({ ...s }));
  }

  // --- Bulk operations ---

  async exportAll(): Promise<ExportData> {
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        workoutDays: [...this.workoutDays],
        exercises: [...this.exercises],
        exerciseDayAssociations: [...this.exerciseDayAssociations],
        workoutLogs: [...this.workoutLogs],
        workoutSets: [...this.workoutSets],
      },
    };
  }

  async importAll(data: ExportData, mergeStrategy: 'merge' | 'replace'): Promise<ImportResult> {
    const result: ImportResult = {
      success: true,
      recordsImported: 0,
      duplicatesSkipped: 0,
      errors: [],
    };

    if (mergeStrategy === 'replace') {
      this.workoutDays = [...data.data.workoutDays];
      this.exercises = [...data.data.exercises];
      this.exerciseDayAssociations = [...data.data.exerciseDayAssociations];
      this.workoutLogs = [...data.data.workoutLogs];
      this.workoutSets = [...data.data.workoutSets];

      result.recordsImported =
        data.data.workoutDays.length +
        data.data.exercises.length +
        data.data.exerciseDayAssociations.length +
        data.data.workoutLogs.length +
        data.data.workoutSets.length;

      return result;
    }

    // Merge strategy: skip records with existing ids
    const collections: Array<{ existing: Array<{ id: string }>; incoming: Array<{ id: string }> }> = [
      { existing: this.workoutDays, incoming: data.data.workoutDays },
      { existing: this.exercises, incoming: data.data.exercises },
      { existing: this.exerciseDayAssociations, incoming: data.data.exerciseDayAssociations },
      { existing: this.workoutLogs, incoming: data.data.workoutLogs },
      { existing: this.workoutSets, incoming: data.data.workoutSets },
    ];

    for (const { existing, incoming } of collections) {
      const existingIds = new Set(existing.map((e) => e.id));
      for (const record of incoming) {
        if (existingIds.has(record.id)) {
          result.duplicatesSkipped++;
        } else {
          existing.push(record);
          existingIds.add(record.id);
          result.recordsImported++;
        }
      }
    }

    return result;
  }

  // --- Storage health ---

  async getStorageUsage(): Promise<{ used: number; quota: number }> {
    const totalRecords =
      this.workoutDays.length +
      this.exercises.length +
      this.exerciseDayAssociations.length +
      this.workoutLogs.length +
      this.workoutSets.length;

    const estimatedBytesPerRecord = 200;
    return {
      used: totalRecords * estimatedBytesPerRecord,
      quota: 50 * 1024 * 1024, // 50MB estimate
    };
  }
}
