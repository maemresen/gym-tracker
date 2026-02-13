import Dexie, { type Table } from 'dexie';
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

class GymTrackerDB extends Dexie {
  workoutDays!: Table<WorkoutDay, string>;
  exercises!: Table<Exercise, string>;
  exerciseDayAssociations!: Table<ExerciseDayAssociation, string>;
  workoutLogs!: Table<WorkoutLog, string>;
  workoutSets!: Table<WorkoutSet, string>;

  constructor() {
    super('GymTrackerDB');
    this.version(1).stores({
      workoutDays: 'id, name, createdAt',
      exercises: 'id, name, isCustom',
      exerciseDayAssociations: 'id, exerciseId, workoutDayId, &[exerciseId+workoutDayId]',
      workoutLogs: 'id, workoutDayId, date, createdAt',
      workoutSets: 'id, workoutLogId, exerciseId, setNumber, createdAt',
    });
  }
}

export class DexieAdapter implements StorageAdapter {
  private db: GymTrackerDB;

  constructor(db?: GymTrackerDB) {
    this.db = db ?? new GymTrackerDB();
  }

  // --- Workout Days ---

  async getWorkoutDays(): Promise<WorkoutDay[]> {
    const days = await this.db.workoutDays.toArray();
    return days.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }

  async addWorkoutDay(name: string): Promise<WorkoutDay> {
    const existing = await this.db.workoutDays
      .filter((d) => d.name === name)
      .first();
    if (existing) {
      throw new Error(`Workout day "${name}" already exists`);
    }

    const now = new Date();
    const day: WorkoutDay = {
      id: uuidv4(),
      name,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.workoutDays.add(day);

    // Read-after-write verification
    const written = await this.db.workoutDays.get(day.id);
    if (!written) {
      throw new Error('Write verification failed for workout day');
    }

    return day;
  }

  async updateWorkoutDay(id: string, name: string): Promise<void> {
    const existing = await this.db.workoutDays
      .filter((d) => d.name === name && d.id !== id)
      .first();
    if (existing) {
      throw new Error(`Workout day "${name}" already exists`);
    }

    await this.db.workoutDays.update(id, { name, updatedAt: new Date() });

    // Read-after-write verification
    const written = await this.db.workoutDays.get(id);
    if (!written || written.name !== name) {
      throw new Error('Write verification failed for workout day update');
    }
  }

  async deleteWorkoutDay(id: string): Promise<void> {
    await this.db.workoutDays.delete(id);
  }

  // --- Exercises ---

  async getExercises(): Promise<Exercise[]> {
    return this.db.exercises.toArray();
  }

  async addExercise(exercise: Omit<Exercise, 'id'>): Promise<Exercise> {
    const newExercise: Exercise = {
      id: uuidv4(),
      ...exercise,
    };

    await this.db.exercises.add(newExercise);

    const written = await this.db.exercises.get(newExercise.id);
    if (!written) {
      throw new Error('Write verification failed for exercise');
    }

    return newExercise;
  }

  // --- Exercise-Day Associations ---

  async getAssociationsForDay(workoutDayId: string): Promise<ExerciseDayAssociation[]> {
    return this.db.exerciseDayAssociations
      .where('workoutDayId')
      .equals(workoutDayId)
      .toArray();
  }

  async upsertAssociation(exerciseId: string, workoutDayId: string): Promise<ExerciseDayAssociation> {
    const existing = await this.db.exerciseDayAssociations
      .where('[exerciseId+workoutDayId]')
      .equals([exerciseId, workoutDayId])
      .first();

    if (existing) {
      const updated: ExerciseDayAssociation = {
        ...existing,
        frequency: existing.frequency + 1,
        lastUsedAt: new Date(),
      };
      await this.db.exerciseDayAssociations.put(updated);
      return updated;
    }

    const association: ExerciseDayAssociation = {
      id: uuidv4(),
      exerciseId,
      workoutDayId,
      frequency: 1,
      lastUsedAt: new Date(),
    };

    await this.db.exerciseDayAssociations.add(association);
    return association;
  }

  // --- Workout Logs ---

  async addWorkoutLog(log: Omit<WorkoutLog, 'id'>): Promise<WorkoutLog> {
    const newLog: WorkoutLog = {
      id: uuidv4(),
      ...log,
    };

    await this.db.workoutLogs.add(newLog);

    const written = await this.db.workoutLogs.get(newLog.id);
    if (!written) {
      throw new Error('Write verification failed for workout log');
    }

    return newLog;
  }

  async getWorkoutLogs(filter?: WorkoutLogFilter): Promise<WorkoutLog[]> {
    let logs: WorkoutLog[];

    if (filter?.workoutDayId) {
      logs = await this.db.workoutLogs
        .where('workoutDayId')
        .equals(filter.workoutDayId)
        .toArray();
    } else {
      logs = await this.db.workoutLogs.toArray();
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
      const setsWithExercise = await this.db.workoutSets
        .where('exerciseId')
        .equals(filter.exerciseId)
        .toArray();
      const logIdsWithExercise = new Set(setsWithExercise.map((s) => s.workoutLogId));
      logs = logs.filter((l) => logIdsWithExercise.has(l.id));
    }

    return logs;
  }

  async getLatestLogForExercise(exerciseId: string): Promise<WorkoutLog | null> {
    const setsForExercise = await this.db.workoutSets
      .where('exerciseId')
      .equals(exerciseId)
      .toArray();

    if (setsForExercise.length === 0) return null;

    const logIds = [...new Set(setsForExercise.map((s) => s.workoutLogId))];
    const logs = await this.db.workoutLogs.bulkGet(logIds);

    const validLogs = logs.filter((l): l is WorkoutLog => l !== undefined);
    if (validLogs.length === 0) return null;

    validLogs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return validLogs[0];
  }

  async updateWorkoutLog(id: string, data: Partial<WorkoutLog>): Promise<void> {
    await this.db.workoutLogs.update(id, data);
  }

  // --- Sets ---

  async addSet(set: Omit<WorkoutSet, 'id'>): Promise<WorkoutSet> {
    const newSet: WorkoutSet = {
      id: uuidv4(),
      ...set,
    };

    await this.db.workoutSets.add(newSet);

    const written = await this.db.workoutSets.get(newSet.id);
    if (!written) {
      throw new Error('Write verification failed for workout set');
    }

    return newSet;
  }

  async updateSet(id: string, data: Partial<WorkoutSet>): Promise<void> {
    await this.db.workoutSets.update(id, data);
  }

  async deleteSet(id: string): Promise<void> {
    await this.db.workoutSets.delete(id);
  }

  async getSetsForLog(logId: string): Promise<WorkoutSet[]> {
    return this.db.workoutSets
      .where('workoutLogId')
      .equals(logId)
      .toArray();
  }

  // --- Bulk operations ---

  async exportAll(): Promise<ExportData> {
    const [workoutDays, exercises, exerciseDayAssociations, workoutLogs, workoutSets] =
      await Promise.all([
        this.db.workoutDays.toArray(),
        this.db.exercises.toArray(),
        this.db.exerciseDayAssociations.toArray(),
        this.db.workoutLogs.toArray(),
        this.db.workoutSets.toArray(),
      ]);

    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        workoutDays,
        exercises,
        exerciseDayAssociations,
        workoutLogs,
        workoutSets,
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
      await Promise.all([
        this.db.workoutDays.clear(),
        this.db.exercises.clear(),
        this.db.exerciseDayAssociations.clear(),
        this.db.workoutLogs.clear(),
        this.db.workoutSets.clear(),
      ]);

      await this.db.workoutDays.bulkAdd(data.data.workoutDays);
      await this.db.exercises.bulkAdd(data.data.exercises);
      await this.db.exerciseDayAssociations.bulkAdd(data.data.exerciseDayAssociations);
      await this.db.workoutLogs.bulkAdd(data.data.workoutLogs);
      await this.db.workoutSets.bulkAdd(data.data.workoutSets);

      result.recordsImported =
        data.data.workoutDays.length +
        data.data.exercises.length +
        data.data.exerciseDayAssociations.length +
        data.data.workoutLogs.length +
        data.data.workoutSets.length;

      return result;
    }

    // Merge strategy: skip records with existing ids
    const tables: Array<{ table: Table<unknown, string>; records: Array<{ id: string }> }> = [
      { table: this.db.workoutDays, records: data.data.workoutDays },
      { table: this.db.exercises, records: data.data.exercises },
      { table: this.db.exerciseDayAssociations, records: data.data.exerciseDayAssociations },
      { table: this.db.workoutLogs, records: data.data.workoutLogs },
      { table: this.db.workoutSets, records: data.data.workoutSets },
    ];

    for (const { table, records } of tables) {
      for (const record of records) {
        const existing = await table.get(record.id);
        if (existing) {
          result.duplicatesSkipped++;
        } else {
          await table.add(record);
          result.recordsImported++;
        }
      }
    }

    return result;
  }

  // --- Storage health ---

  async getStorageUsage(): Promise<{ used: number; quota: number }> {
    if (navigator?.storage?.estimate) {
      const estimate = await navigator.storage.estimate();
      return {
        used: estimate.usage ?? 0,
        quota: estimate.quota ?? 0,
      };
    }

    // Fallback estimate based on record counts
    const counts = await Promise.all([
      this.db.workoutDays.count(),
      this.db.exercises.count(),
      this.db.exerciseDayAssociations.count(),
      this.db.workoutLogs.count(),
      this.db.workoutSets.count(),
    ]);

    const totalRecords = counts.reduce((sum, c) => sum + c, 0);
    const estimatedBytesPerRecord = 200;
    const used = totalRecords * estimatedBytesPerRecord;
    const quota = 50 * 1024 * 1024; // 50MB estimate for IndexedDB

    return { used, quota };
  }
}
