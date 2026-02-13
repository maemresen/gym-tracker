import { v4 as uuidv4 } from 'uuid';
import type {
  WorkoutDay,
  Exercise,
  ExerciseDayAssociation,
  WorkoutLog,
  WorkoutSet,
  WorkoutLogFilter,
} from '../models/types';
import type { ExportData, ImportResult } from '../models/export-schema';
import { SCHEMA_VERSION } from '../models/export-schema';
import type { StorageAdapter } from './storage-adapter';

const KEYS = {
  workoutDays: 'gym-tracker:workoutDays',
  exercises: 'gym-tracker:exercises',
  exerciseDayAssociations: 'gym-tracker:exerciseDayAssociations',
  workoutLogs: 'gym-tracker:workoutLogs',
  workoutSets: 'gym-tracker:workoutSets',
} as const;

/** Fields that are stored as ISO strings and need to be parsed back to Date objects. */
const DATE_FIELDS: Record<string, string[]> = {
  workoutDays: ['createdAt', 'updatedAt'],
  exercises: ['createdAt'],
  exerciseDayAssociations: ['lastUsedAt'],
  workoutLogs: ['date', 'createdAt', 'completedAt'],
  workoutSets: ['createdAt', 'updatedAt'],
};

function reviveDates<T>(obj: Record<string, unknown>, fields: string[]): T {
  const result = { ...obj };
  for (const field of fields) {
    if (result[field] != null) {
      result[field] = new Date(result[field] as string);
    }
  }
  return result as T;
}

export class LocalStorageAdapter implements StorageAdapter {
  private read<T>(key: string, dateFields: string[]): T[] {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: Record<string, unknown>[] = JSON.parse(raw);
    return parsed.map((item) => reviveDates<T>(item, dateFields));
  }

  private write<T>(key: string, data: T[]): void {
    localStorage.setItem(key, JSON.stringify(data));
  }

  // --- Workout Days ---

  async getWorkoutDays(): Promise<WorkoutDay[]> {
    const days = this.read<WorkoutDay>(KEYS.workoutDays, DATE_FIELDS.workoutDays);
    return days.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }

  async addWorkoutDay(name: string): Promise<WorkoutDay> {
    const days = this.read<WorkoutDay>(KEYS.workoutDays, DATE_FIELDS.workoutDays);
    if (days.some((d) => d.name === name)) {
      throw new Error(`Workout day "${name}" already exists`);
    }

    const now = new Date();
    const day: WorkoutDay = { id: uuidv4(), name, createdAt: now, updatedAt: now };
    days.push(day);
    this.write(KEYS.workoutDays, days);

    // Read-after-write verification
    const written = this.read<WorkoutDay>(KEYS.workoutDays, DATE_FIELDS.workoutDays);
    if (!written.find((d) => d.id === day.id)) {
      throw new Error('Write verification failed for workout day');
    }

    return day;
  }

  async updateWorkoutDay(id: string, name: string): Promise<void> {
    const days = this.read<WorkoutDay>(KEYS.workoutDays, DATE_FIELDS.workoutDays);
    if (days.some((d) => d.name === name && d.id !== id)) {
      throw new Error(`Workout day "${name}" already exists`);
    }

    const idx = days.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error(`Workout day with id "${id}" not found`);

    days[idx] = { ...days[idx], name, updatedAt: new Date() };
    this.write(KEYS.workoutDays, days);

    // Read-after-write verification
    const written = this.read<WorkoutDay>(KEYS.workoutDays, DATE_FIELDS.workoutDays);
    const verified = written.find((d) => d.id === id);
    if (!verified || verified.name !== name) {
      throw new Error('Write verification failed for workout day update');
    }
  }

  async deleteWorkoutDay(id: string): Promise<void> {
    const days = this.read<WorkoutDay>(KEYS.workoutDays, DATE_FIELDS.workoutDays);
    this.write(KEYS.workoutDays, days.filter((d) => d.id !== id));
  }

  // --- Exercises ---

  async getExercises(): Promise<Exercise[]> {
    return this.read<Exercise>(KEYS.exercises, DATE_FIELDS.exercises);
  }

  async addExercise(exercise: Omit<Exercise, 'id'>): Promise<Exercise> {
    const exercises = this.read<Exercise>(KEYS.exercises, DATE_FIELDS.exercises);
    const newExercise: Exercise = { id: uuidv4(), ...exercise };
    exercises.push(newExercise);
    this.write(KEYS.exercises, exercises);

    const written = this.read<Exercise>(KEYS.exercises, DATE_FIELDS.exercises);
    if (!written.find((e) => e.id === newExercise.id)) {
      throw new Error('Write verification failed for exercise');
    }

    return newExercise;
  }

  // --- Exercise-Day Associations ---

  async getAssociationsForDay(workoutDayId: string): Promise<ExerciseDayAssociation[]> {
    const all = this.read<ExerciseDayAssociation>(KEYS.exerciseDayAssociations, DATE_FIELDS.exerciseDayAssociations);
    return all.filter((a) => a.workoutDayId === workoutDayId);
  }

  async upsertAssociation(exerciseId: string, workoutDayId: string): Promise<ExerciseDayAssociation> {
    const all = this.read<ExerciseDayAssociation>(KEYS.exerciseDayAssociations, DATE_FIELDS.exerciseDayAssociations);
    const existing = all.find((a) => a.exerciseId === exerciseId && a.workoutDayId === workoutDayId);

    if (existing) {
      existing.frequency += 1;
      existing.lastUsedAt = new Date();
      this.write(KEYS.exerciseDayAssociations, all);
      return existing;
    }

    const association: ExerciseDayAssociation = {
      id: uuidv4(),
      exerciseId,
      workoutDayId,
      frequency: 1,
      lastUsedAt: new Date(),
    };
    all.push(association);
    this.write(KEYS.exerciseDayAssociations, all);
    return association;
  }

  // --- Workout Logs ---

  async addWorkoutLog(log: Omit<WorkoutLog, 'id'>): Promise<WorkoutLog> {
    const logs = this.read<WorkoutLog>(KEYS.workoutLogs, DATE_FIELDS.workoutLogs);
    const newLog: WorkoutLog = { id: uuidv4(), ...log };
    logs.push(newLog);
    this.write(KEYS.workoutLogs, logs);

    const written = this.read<WorkoutLog>(KEYS.workoutLogs, DATE_FIELDS.workoutLogs);
    if (!written.find((l) => l.id === newLog.id)) {
      throw new Error('Write verification failed for workout log');
    }

    return newLog;
  }

  async getWorkoutLogs(filter?: WorkoutLogFilter): Promise<WorkoutLog[]> {
    let logs = this.read<WorkoutLog>(KEYS.workoutLogs, DATE_FIELDS.workoutLogs);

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
      const sets = this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets);
      const logIdsWithExercise = new Set(
        sets.filter((s) => s.exerciseId === filter.exerciseId).map((s) => s.workoutLogId)
      );
      logs = logs.filter((l) => logIdsWithExercise.has(l.id));
    }

    return logs;
  }

  async getLatestLogForExercise(exerciseId: string): Promise<WorkoutLog | null> {
    const sets = this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets);
    const logIds = [...new Set(sets.filter((s) => s.exerciseId === exerciseId).map((s) => s.workoutLogId))];

    if (logIds.length === 0) return null;

    const allLogs = this.read<WorkoutLog>(KEYS.workoutLogs, DATE_FIELDS.workoutLogs);
    const matchingLogs = allLogs.filter((l) => logIds.includes(l.id));

    if (matchingLogs.length === 0) return null;

    matchingLogs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return matchingLogs[0];
  }

  async updateWorkoutLog(id: string, data: Partial<WorkoutLog>): Promise<void> {
    const logs = this.read<WorkoutLog>(KEYS.workoutLogs, DATE_FIELDS.workoutLogs);
    const idx = logs.findIndex((l) => l.id === id);
    if (idx !== -1) {
      logs[idx] = { ...logs[idx], ...data };
      this.write(KEYS.workoutLogs, logs);
    }
  }

  // --- Sets ---

  async addSet(set: Omit<WorkoutSet, 'id'>): Promise<WorkoutSet> {
    const sets = this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets);
    const newSet: WorkoutSet = { id: uuidv4(), ...set };
    sets.push(newSet);
    this.write(KEYS.workoutSets, sets);

    const written = this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets);
    if (!written.find((s) => s.id === newSet.id)) {
      throw new Error('Write verification failed for workout set');
    }

    return newSet;
  }

  async updateSet(id: string, data: Partial<WorkoutSet>): Promise<void> {
    const sets = this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets);
    const idx = sets.findIndex((s) => s.id === id);
    if (idx !== -1) {
      sets[idx] = { ...sets[idx], ...data };
      this.write(KEYS.workoutSets, sets);
    }
  }

  async deleteSet(id: string): Promise<void> {
    const sets = this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets);
    this.write(KEYS.workoutSets, sets.filter((s) => s.id !== id));
  }

  async getSetsForLog(logId: string): Promise<WorkoutSet[]> {
    const sets = this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets);
    return sets.filter((s) => s.workoutLogId === logId);
  }

  // --- Bulk operations ---

  async exportAll(): Promise<ExportData> {
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        workoutDays: this.read<WorkoutDay>(KEYS.workoutDays, DATE_FIELDS.workoutDays),
        exercises: this.read<Exercise>(KEYS.exercises, DATE_FIELDS.exercises),
        exerciseDayAssociations: this.read<ExerciseDayAssociation>(KEYS.exerciseDayAssociations, DATE_FIELDS.exerciseDayAssociations),
        workoutLogs: this.read<WorkoutLog>(KEYS.workoutLogs, DATE_FIELDS.workoutLogs),
        workoutSets: this.read<WorkoutSet>(KEYS.workoutSets, DATE_FIELDS.workoutSets),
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
      this.write(KEYS.workoutDays, data.data.workoutDays);
      this.write(KEYS.exercises, data.data.exercises);
      this.write(KEYS.exerciseDayAssociations, data.data.exerciseDayAssociations);
      this.write(KEYS.workoutLogs, data.data.workoutLogs);
      this.write(KEYS.workoutSets, data.data.workoutSets);

      result.recordsImported =
        data.data.workoutDays.length +
        data.data.exercises.length +
        data.data.exerciseDayAssociations.length +
        data.data.workoutLogs.length +
        data.data.workoutSets.length;

      return result;
    }

    // Merge strategy: skip records with existing ids
    const collections: Array<{ key: string; dateFields: string[]; incoming: Array<{ id: string }> }> = [
      { key: KEYS.workoutDays, dateFields: DATE_FIELDS.workoutDays, incoming: data.data.workoutDays },
      { key: KEYS.exercises, dateFields: DATE_FIELDS.exercises, incoming: data.data.exercises },
      { key: KEYS.exerciseDayAssociations, dateFields: DATE_FIELDS.exerciseDayAssociations, incoming: data.data.exerciseDayAssociations },
      { key: KEYS.workoutLogs, dateFields: DATE_FIELDS.workoutLogs, incoming: data.data.workoutLogs },
      { key: KEYS.workoutSets, dateFields: DATE_FIELDS.workoutSets, incoming: data.data.workoutSets },
    ];

    for (const { key, dateFields, incoming } of collections) {
      const existing = this.read<{ id: string }>(key, dateFields);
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

      this.write(key, existing);
    }

    return result;
  }

  // --- Storage health ---

  async getStorageUsage(): Promise<{ used: number; quota: number }> {
    let used = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        // Each char is 2 bytes in JS strings (UTF-16)
        used += (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2;
      }
    }

    // localStorage quota is typically ~5MB
    const quota = 5 * 1024 * 1024;
    return { used, quota };
  }
}
