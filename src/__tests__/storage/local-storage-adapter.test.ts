import { describe, it, expect, beforeEach } from 'vitest';
import { LocalStorageAdapter } from '../../storage/local-storage-adapter';
import type { WorkoutDay, WorkoutLog, WorkoutSet } from '../../models/types';

describe('LocalStorageAdapter', () => {
  let adapter: LocalStorageAdapter;

  beforeEach(() => {
    localStorage.clear();
    adapter = new LocalStorageAdapter();
  });

  // --- Workout Days ---

  describe('getWorkoutDays', () => {
    it('returns empty array when no data exists', async () => {
      expect(await adapter.getWorkoutDays()).toEqual([]);
    });

    it('returns workout days sorted alphabetically', async () => {
      await adapter.addWorkoutDay('Push');
      await adapter.addWorkoutDay('Legs');
      await adapter.addWorkoutDay('Arms');

      const days = await adapter.getWorkoutDays();
      expect(days.map((d) => d.name)).toEqual(['Arms', 'Legs', 'Push']);
    });
  });

  describe('addWorkoutDay', () => {
    it('creates a workout day with correct fields', async () => {
      const day = await adapter.addWorkoutDay('Pull');
      expect(day.name).toBe('Pull');
      expect(day.id).toBeDefined();
      expect(day.createdAt).toBeInstanceOf(Date);
      expect(day.updatedAt).toBeInstanceOf(Date);
    });

    it('rejects duplicate names', async () => {
      await adapter.addWorkoutDay('Push');
      await expect(adapter.addWorkoutDay('Push')).rejects.toThrow('already exists');
    });
  });

  describe('updateWorkoutDay', () => {
    it('updates the name', async () => {
      const day = await adapter.addWorkoutDay('Push');
      await adapter.updateWorkoutDay(day.id, 'Pull');
      const days = await adapter.getWorkoutDays();
      expect(days[0].name).toBe('Pull');
    });

    it('rejects rename to existing name', async () => {
      const day1 = await adapter.addWorkoutDay('Push');
      await adapter.addWorkoutDay('Pull');
      await expect(adapter.updateWorkoutDay(day1.id, 'Pull')).rejects.toThrow('already exists');
    });

    it('throws if id not found', async () => {
      await expect(adapter.updateWorkoutDay('nonexistent', 'X')).rejects.toThrow('not found');
    });
  });

  describe('deleteWorkoutDay', () => {
    it('removes the workout day but retains logs', async () => {
      const day = await adapter.addWorkoutDay('Push');
      const log = await adapter.addWorkoutLog({
        workoutDayId: day.id,
        date: new Date(),
        createdAt: new Date(),
      });

      await adapter.deleteWorkoutDay(day.id);

      expect(await adapter.getWorkoutDays()).toHaveLength(0);
      const logs = await adapter.getWorkoutLogs();
      expect(logs).toHaveLength(1);
      expect(logs[0].id).toBe(log.id);
    });
  });

  // --- Exercises ---

  describe('addExercise', () => {
    it('creates and retrieves an exercise', async () => {
      const ex = await adapter.addExercise({ name: 'Bench Press', isCustom: true, createdAt: new Date() });
      expect(ex.id).toBeDefined();
      const all = await adapter.getExercises();
      expect(all).toHaveLength(1);
      expect(all[0].name).toBe('Bench Press');
    });
  });

  // --- Associations ---

  describe('upsertAssociation', () => {
    it('creates a new association with frequency 1', async () => {
      const assoc = await adapter.upsertAssociation('ex1', 'day1');
      expect(assoc.frequency).toBe(1);
    });

    it('increments frequency on subsequent calls', async () => {
      await adapter.upsertAssociation('ex1', 'day1');
      const assoc = await adapter.upsertAssociation('ex1', 'day1');
      expect(assoc.frequency).toBe(2);
    });

    it('filters by workout day', async () => {
      await adapter.upsertAssociation('ex1', 'day1');
      await adapter.upsertAssociation('ex2', 'day2');
      const forDay1 = await adapter.getAssociationsForDay('day1');
      expect(forDay1).toHaveLength(1);
      expect(forDay1[0].exerciseId).toBe('ex1');
    });
  });

  // --- Workout Logs ---

  describe('addWorkoutLog', () => {
    it('creates and retrieves a log', async () => {
      const log = await adapter.addWorkoutLog({
        workoutDayId: 'day1',
        date: new Date('2024-01-15'),
        createdAt: new Date(),
      });
      expect(log.id).toBeDefined();
      const logs = await adapter.getWorkoutLogs();
      expect(logs).toHaveLength(1);
    });
  });

  describe('getWorkoutLogs with filters', () => {
    it('filters by workoutDayId', async () => {
      await adapter.addWorkoutLog({ workoutDayId: 'day1', date: new Date(), createdAt: new Date() });
      await adapter.addWorkoutLog({ workoutDayId: 'day2', date: new Date(), createdAt: new Date() });
      const logs = await adapter.getWorkoutLogs({ workoutDayId: 'day1' });
      expect(logs).toHaveLength(1);
    });

    it('filters by date range', async () => {
      await adapter.addWorkoutLog({ workoutDayId: 'day1', date: new Date('2024-01-10'), createdAt: new Date() });
      await adapter.addWorkoutLog({ workoutDayId: 'day1', date: new Date('2024-01-20'), createdAt: new Date() });
      const logs = await adapter.getWorkoutLogs({
        startDate: new Date('2024-01-15'),
        endDate: new Date('2024-01-25'),
      });
      expect(logs).toHaveLength(1);
    });
  });

  describe('getLatestLogForExercise', () => {
    it('returns null when no sets exist', async () => {
      expect(await adapter.getLatestLogForExercise('ex1')).toBeNull();
    });

    it('returns the most recent log containing sets for the exercise', async () => {
      const log1 = await adapter.addWorkoutLog({ workoutDayId: 'day1', date: new Date('2024-01-10'), createdAt: new Date() });
      const log2 = await adapter.addWorkoutLog({ workoutDayId: 'day1', date: new Date('2024-01-20'), createdAt: new Date() });

      await adapter.addSet({ workoutLogId: log1.id, exerciseId: 'ex1', setNumber: 1, weightLevel: 50, reps: 10, createdAt: new Date(), updatedAt: new Date() });
      await adapter.addSet({ workoutLogId: log2.id, exerciseId: 'ex1', setNumber: 1, weightLevel: 55, reps: 8, createdAt: new Date(), updatedAt: new Date() });

      const latest = await adapter.getLatestLogForExercise('ex1');
      expect(latest?.id).toBe(log2.id);
    });
  });

  describe('updateWorkoutLog', () => {
    it('updates log fields', async () => {
      const log = await adapter.addWorkoutLog({ workoutDayId: 'day1', date: new Date(), createdAt: new Date() });
      const completedAt = new Date();
      await adapter.updateWorkoutLog(log.id, { completedAt });
      const logs = await adapter.getWorkoutLogs();
      expect(logs[0].completedAt).toEqual(completedAt);
    });
  });

  // --- Sets ---

  describe('addSet / getSetsForLog', () => {
    it('creates and retrieves sets for a log', async () => {
      const set = await adapter.addSet({
        workoutLogId: 'log1', exerciseId: 'ex1', setNumber: 1,
        weightLevel: 100, reps: 10, createdAt: new Date(), updatedAt: new Date(),
      });
      expect(set.id).toBeDefined();
      const sets = await adapter.getSetsForLog('log1');
      expect(sets).toHaveLength(1);
      expect(sets[0].weightLevel).toBe(100);
    });
  });

  describe('updateSet', () => {
    it('updates set fields', async () => {
      const set = await adapter.addSet({
        workoutLogId: 'log1', exerciseId: 'ex1', setNumber: 1,
        weightLevel: 100, reps: 10, createdAt: new Date(), updatedAt: new Date(),
      });
      await adapter.updateSet(set.id, { weightLevel: 110, reps: 8 });
      const sets = await adapter.getSetsForLog('log1');
      expect(sets[0].weightLevel).toBe(110);
      expect(sets[0].reps).toBe(8);
    });
  });

  describe('deleteSet', () => {
    it('removes the set', async () => {
      const set = await adapter.addSet({
        workoutLogId: 'log1', exerciseId: 'ex1', setNumber: 1,
        weightLevel: 100, reps: 10, createdAt: new Date(), updatedAt: new Date(),
      });
      await adapter.deleteSet(set.id);
      expect(await adapter.getSetsForLog('log1')).toHaveLength(0);
    });
  });

  // --- Bulk operations ---

  describe('exportAll', () => {
    it('exports all data with schema version', async () => {
      await adapter.addWorkoutDay('Push');
      await adapter.addExercise({ name: 'Bench', isCustom: false, createdAt: new Date() });

      const exported = await adapter.exportAll();
      expect(exported.schemaVersion).toBe('1.0.0');
      expect(exported.data.workoutDays).toHaveLength(1);
      expect(exported.data.exercises).toHaveLength(1);
    });
  });

  describe('importAll', () => {
    it('replaces all data on replace strategy', async () => {
      await adapter.addWorkoutDay('Old');
      const exportData = await adapter.exportAll();
      exportData.data.workoutDays = [{ id: 'new-id', name: 'New', createdAt: new Date(), updatedAt: new Date() }];

      const result = await adapter.importAll(exportData, 'replace');
      expect(result.recordsImported).toBeGreaterThan(0);
      const days = await adapter.getWorkoutDays();
      expect(days).toHaveLength(1);
      expect(days[0].name).toBe('New');
    });

    it('merges without duplicates on merge strategy', async () => {
      const day = await adapter.addWorkoutDay('Push');
      const exported = await adapter.exportAll();

      const result = await adapter.importAll(exported, 'merge');
      expect(result.duplicatesSkipped).toBeGreaterThan(0);
      expect(result.recordsImported).toBe(0);
      const days = await adapter.getWorkoutDays();
      expect(days).toHaveLength(1);
    });
  });

  // --- Storage health ---

  describe('getStorageUsage', () => {
    it('returns used and quota values', async () => {
      await adapter.addWorkoutDay('Push');
      const usage = await adapter.getStorageUsage();
      expect(usage.used).toBeGreaterThan(0);
      expect(usage.quota).toBe(5 * 1024 * 1024);
    });
  });

  // --- Date serialization ---

  describe('date round-trip', () => {
    it('preserves Date objects through serialization', async () => {
      const date = new Date('2024-06-15T10:30:00.000Z');
      const log = await adapter.addWorkoutLog({
        workoutDayId: 'day1',
        date,
        createdAt: date,
      });

      const logs = await adapter.getWorkoutLogs();
      expect(logs[0].date).toBeInstanceOf(Date);
      expect(logs[0].date.toISOString()).toBe(date.toISOString());
      expect(logs[0].createdAt).toBeInstanceOf(Date);
    });
  });
});
