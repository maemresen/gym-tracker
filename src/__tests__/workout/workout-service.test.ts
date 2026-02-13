import { describe, it, expect, beforeEach } from 'vitest';
import { WorkoutService } from '../../workout/workout-service';
import { InMemoryStorageAdapter } from '../helpers/test-storage';
import type { SetInput } from '../../models/types';

describe('WorkoutService', () => {
  let storage: InMemoryStorageAdapter;
  let service: WorkoutService;

  beforeEach(() => {
    storage = new InMemoryStorageAdapter();
    service = new WorkoutService(storage);
  });

  describe('startWorkout', () => {
    it('creates a log with today\'s date', async () => {
      const day = await storage.addWorkoutDay('Push');
      const before = new Date();
      const log = await service.startWorkout(day.id);
      const after = new Date();

      expect(log.id).toBeDefined();
      expect(log.workoutDayId).toBe(day.id);
      expect(log.date.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(log.date.getTime()).toBeLessThanOrEqual(after.getTime());
      expect(log.createdAt).toBeDefined();
      expect(log.completedAt).toBeUndefined();
    });

    it('persists the log to storage', async () => {
      const day = await storage.addWorkoutDay('Pull');
      const log = await service.startWorkout(day.id);
      const logs = await storage.getWorkoutLogs();

      expect(logs).toHaveLength(1);
      expect(logs[0].id).toBe(log.id);
    });
  });

  describe('addSetToWorkout', () => {
    it('creates a set and updates association', async () => {
      const day = await storage.addWorkoutDay('Legs');
      const exercise = await storage.addExercise({
        name: 'Squat',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await service.startWorkout(day.id);

      const input: SetInput = {
        exerciseId: exercise.id,
        weightLevel: 100,
        reps: 8,
        setNumber: 1,
        notes: 'Felt good',
      };

      const set = await service.addSetToWorkout(log.id, input);

      expect(set.id).toBeDefined();
      expect(set.workoutLogId).toBe(log.id);
      expect(set.exerciseId).toBe(exercise.id);
      expect(set.weightLevel).toBe(100);
      expect(set.reps).toBe(8);
      expect(set.setNumber).toBe(1);
      expect(set.notes).toBe('Felt good');

      // Verify association was created
      const associations = await storage.getAssociationsForDay(day.id);
      expect(associations).toHaveLength(1);
      expect(associations[0].exerciseId).toBe(exercise.id);
      expect(associations[0].frequency).toBe(1);
    });

    it('increments association frequency on repeated use', async () => {
      const day = await storage.addWorkoutDay('Push');
      const exercise = await storage.addExercise({
        name: 'Bench Press',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await service.startWorkout(day.id);

      await service.addSetToWorkout(log.id, {
        exerciseId: exercise.id,
        weightLevel: 80,
        reps: 10,
        setNumber: 1,
      });
      await service.addSetToWorkout(log.id, {
        exerciseId: exercise.id,
        weightLevel: 85,
        reps: 8,
        setNumber: 2,
      });

      const associations = await storage.getAssociationsForDay(day.id);
      expect(associations).toHaveLength(1);
      expect(associations[0].frequency).toBe(2);
    });

    it('rejects zero weight', async () => {
      const day = await storage.addWorkoutDay('Push');
      const exercise = await storage.addExercise({
        name: 'Bench',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await service.startWorkout(day.id);

      await expect(
        service.addSetToWorkout(log.id, {
          exerciseId: exercise.id,
          weightLevel: 0,
          reps: 10,
          setNumber: 1,
        })
      ).rejects.toThrow('Weight must be greater than zero');
    });

    it('rejects negative reps', async () => {
      const day = await storage.addWorkoutDay('Pull');
      const exercise = await storage.addExercise({
        name: 'Pull-up',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await service.startWorkout(day.id);

      await expect(
        service.addSetToWorkout(log.id, {
          exerciseId: exercise.id,
          weightLevel: 50,
          reps: -5,
          setNumber: 1,
        })
      ).rejects.toThrow('Reps must be greater than zero');
    });
  });

  describe('updateSet', () => {
    it('updates only specified fields', async () => {
      const day = await storage.addWorkoutDay('Legs');
      const exercise = await storage.addExercise({
        name: 'Leg Press',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await service.startWorkout(day.id);
      const set = await service.addSetToWorkout(log.id, {
        exerciseId: exercise.id,
        weightLevel: 200,
        reps: 12,
        setNumber: 1,
        notes: 'Original',
      });

      await service.updateSet(set.id, { weightLevel: 220 });

      const sets = await storage.getSetsForLog(log.id);
      expect(sets).toHaveLength(1);
      expect(sets[0].weightLevel).toBe(220);
      expect(sets[0].reps).toBe(12); // unchanged
      expect(sets[0].exerciseId).toBe(exercise.id); // identity preserved
      expect(sets[0].setNumber).toBe(1); // identity preserved
    });

    it('updates notes without touching weight/reps', async () => {
      const day = await storage.addWorkoutDay('Push');
      const exercise = await storage.addExercise({
        name: 'OHP',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await service.startWorkout(day.id);
      const set = await service.addSetToWorkout(log.id, {
        exerciseId: exercise.id,
        weightLevel: 60,
        reps: 8,
        setNumber: 1,
      });

      await service.updateSet(set.id, { notes: 'Added note' });

      const sets = await storage.getSetsForLog(log.id);
      expect(sets[0].notes).toBe('Added note');
      expect(sets[0].weightLevel).toBe(60);
      expect(sets[0].reps).toBe(8);
    });
  });

  describe('deleteSet', () => {
    it('removes the set from storage', async () => {
      const day = await storage.addWorkoutDay('Pull');
      const exercise = await storage.addExercise({
        name: 'Row',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await service.startWorkout(day.id);
      const set = await service.addSetToWorkout(log.id, {
        exerciseId: exercise.id,
        weightLevel: 70,
        reps: 10,
        setNumber: 1,
      });

      await service.deleteSet(set.id);

      const sets = await storage.getSetsForLog(log.id);
      expect(sets).toHaveLength(0);
    });
  });

  describe('completeWorkout', () => {
    it('sets completedAt timestamp', async () => {
      const day = await storage.addWorkoutDay('Legs');
      const log = await service.startWorkout(day.id);

      expect(log.completedAt).toBeUndefined();

      const before = new Date();
      await service.completeWorkout(log.id);
      const after = new Date();

      const logs = await storage.getWorkoutLogs();
      expect(logs[0].completedAt).toBeDefined();
      expect(logs[0].completedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(logs[0].completedAt!.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });
});
