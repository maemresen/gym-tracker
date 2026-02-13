import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryStorageAdapter } from '../helpers/test-storage';
import { SuggestionEngine } from '../../workout/suggestion-engine';

describe('SuggestionEngine', () => {
  let storage: InMemoryStorageAdapter;
  let engine: SuggestionEngine;

  beforeEach(() => {
    storage = new InMemoryStorageAdapter();
    engine = new SuggestionEngine(storage);
  });

  describe('getExerciseSuggestions', () => {
    it('returns empty array for a day with no history', async () => {
      const day = await storage.addWorkoutDay('Push');
      const suggestions = await engine.getExerciseSuggestions(day.id);
      expect(suggestions).toEqual([]);
    });

    it('returns suggestions ordered by frequency descending', async () => {
      const day = await storage.addWorkoutDay('Pull');
      const ex1 = await storage.addExercise({ name: 'Pull Up', isCustom: false, createdAt: new Date() });
      const ex2 = await storage.addExercise({ name: 'Row', isCustom: false, createdAt: new Date() });

      // ex1 used 3 times, ex2 used 1 time
      await storage.upsertAssociation(ex1.id, day.id);
      await storage.upsertAssociation(ex1.id, day.id);
      await storage.upsertAssociation(ex1.id, day.id);
      await storage.upsertAssociation(ex2.id, day.id);

      const suggestions = await engine.getExerciseSuggestions(day.id);

      expect(suggestions).toHaveLength(2);
      expect(suggestions[0].exercise.id).toBe(ex1.id);
      expect(suggestions[0].frequency).toBe(3);
      expect(suggestions[1].exercise.id).toBe(ex2.id);
      expect(suggestions[1].frequency).toBe(1);
    });

    it('does not include associations from other workout days', async () => {
      const day1 = await storage.addWorkoutDay('Push');
      const day2 = await storage.addWorkoutDay('Pull');
      const ex = await storage.addExercise({ name: 'Bench Press', isCustom: false, createdAt: new Date() });

      await storage.upsertAssociation(ex.id, day1.id);

      const suggestions = await engine.getExerciseSuggestions(day2.id);
      expect(suggestions).toEqual([]);
    });
  });

  describe('getWeightRepSuggestion', () => {
    it('returns null for exercise with no history', async () => {
      const result = await engine.getWeightRepSuggestion('nonexistent-id');
      expect(result).toBeNull();
    });

    it('returns most recent log sets and date', async () => {
      const day = await storage.addWorkoutDay('Legs');
      const ex = await storage.addExercise({ name: 'Squat', isCustom: false, createdAt: new Date() });

      const olderDate = new Date('2024-01-01');
      const newerDate = new Date('2024-06-15');

      const olderLog = await storage.addWorkoutLog({
        workoutDayId: day.id,
        date: olderDate,
        createdAt: olderDate,
      });
      await storage.addSet({
        workoutLogId: olderLog.id,
        exerciseId: ex.id,
        setNumber: 1,
        weightLevel: 50,
        reps: 10,
        createdAt: olderDate,
        updatedAt: olderDate,
      });

      const newerLog = await storage.addWorkoutLog({
        workoutDayId: day.id,
        date: newerDate,
        createdAt: newerDate,
      });
      await storage.addSet({
        workoutLogId: newerLog.id,
        exerciseId: ex.id,
        setNumber: 1,
        weightLevel: 60,
        reps: 8,
        createdAt: newerDate,
        updatedAt: newerDate,
      });
      await storage.addSet({
        workoutLogId: newerLog.id,
        exerciseId: ex.id,
        setNumber: 2,
        weightLevel: 65,
        reps: 6,
        createdAt: newerDate,
        updatedAt: newerDate,
      });

      const result = await engine.getWeightRepSuggestion(ex.id);

      expect(result).not.toBeNull();
      expect(result!.previousDate).toEqual(newerDate);
      expect(result!.sets).toHaveLength(2);
      expect(result!.sets).toEqual(
        expect.arrayContaining([
          { setNumber: 1, weightLevel: 60, reps: 8 },
          { setNumber: 2, weightLevel: 65, reps: 6 },
        ])
      );
    });

    it('filters sets to only the target exercise', async () => {
      const day = await storage.addWorkoutDay('Push');
      const ex1 = await storage.addExercise({ name: 'Bench Press', isCustom: false, createdAt: new Date() });
      const ex2 = await storage.addExercise({ name: 'Shoulder Press', isCustom: false, createdAt: new Date() });

      const logDate = new Date('2024-06-15');
      const log = await storage.addWorkoutLog({
        workoutDayId: day.id,
        date: logDate,
        createdAt: logDate,
      });

      // Both exercises in the same log
      await storage.addSet({
        workoutLogId: log.id,
        exerciseId: ex1.id,
        setNumber: 1,
        weightLevel: 80,
        reps: 5,
        createdAt: logDate,
        updatedAt: logDate,
      });
      await storage.addSet({
        workoutLogId: log.id,
        exerciseId: ex2.id,
        setNumber: 1,
        weightLevel: 40,
        reps: 10,
        createdAt: logDate,
        updatedAt: logDate,
      });

      const result = await engine.getWeightRepSuggestion(ex1.id);

      expect(result).not.toBeNull();
      expect(result!.sets).toHaveLength(1);
      expect(result!.sets[0]).toEqual({ setNumber: 1, weightLevel: 80, reps: 5 });
    });
  });

  describe('searchExercises', () => {
    it('finds exercises case-insensitively', async () => {
      await storage.addExercise({ name: 'Bench Press', isCustom: false, createdAt: new Date() });
      await storage.addExercise({ name: 'Leg Curl', isCustom: false, createdAt: new Date() });

      const results = await engine.searchExercises('bench');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('Bench Press');
    });

    it('finds exercises with uppercase query', async () => {
      await storage.addExercise({ name: 'bench press', isCustom: false, createdAt: new Date() });

      const results = await engine.searchExercises('BENCH');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('bench press');
    });

    it('returns empty array for no matches', async () => {
      await storage.addExercise({ name: 'Bench Press', isCustom: false, createdAt: new Date() });

      const results = await engine.searchExercises('squat');
      expect(results).toEqual([]);
    });

    it('matches substring anywhere in name', async () => {
      await storage.addExercise({ name: 'Incline Bench Press', isCustom: false, createdAt: new Date() });

      const results = await engine.searchExercises('bench');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('Incline Bench Press');
    });

    it('returns all exercises for empty query', async () => {
      await storage.addExercise({ name: 'Squat', isCustom: false, createdAt: new Date() });
      await storage.addExercise({ name: 'Deadlift', isCustom: false, createdAt: new Date() });

      const results = await engine.searchExercises('');
      expect(results).toHaveLength(2);
    });
  });
});
