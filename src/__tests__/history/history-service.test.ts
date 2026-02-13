import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryStorageAdapter } from '../helpers/test-storage';
import { HistoryService } from '../../history/history-service';

describe('HistoryService', () => {
  let storage: InMemoryStorageAdapter;
  let historyService: HistoryService;

  beforeEach(() => {
    storage = new InMemoryStorageAdapter();
    historyService = new HistoryService(storage);
  });

  it('returns empty array when no history exists', async () => {
    const result = await historyService.getHistory();
    expect(result).toEqual([]);
  });

  it('returns history sorted by date descending', async () => {
    const day = await storage.addWorkoutDay('Push');

    const log1 = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-01-01'),
      createdAt: new Date('2024-01-01'),
    });
    const log2 = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-01-03'),
      createdAt: new Date('2024-01-03'),
    });
    const log3 = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-01-02'),
      createdAt: new Date('2024-01-02'),
    });

    const result = await historyService.getHistory();

    expect(result).toHaveLength(3);
    expect(result[0].id).toBe(log2.id);
    expect(result[1].id).toBe(log3.id);
    expect(result[2].id).toBe(log1.id);
  });

  it('includes sets for each log', async () => {
    const day = await storage.addWorkoutDay('Pull');
    const exercise = await storage.addExercise({
      name: 'Pull Up',
      isCustom: false,
      createdAt: new Date(),
    });

    const log = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-02-01'),
      createdAt: new Date('2024-02-01'),
    });

    const now = new Date();
    await storage.addSet({
      workoutLogId: log.id,
      exerciseId: exercise.id,
      setNumber: 1,
      weightLevel: 50,
      reps: 10,
      createdAt: now,
      updatedAt: now,
    });
    await storage.addSet({
      workoutLogId: log.id,
      exerciseId: exercise.id,
      setNumber: 2,
      weightLevel: 55,
      reps: 8,
      createdAt: now,
      updatedAt: now,
    });

    const result = await historyService.getHistory();

    expect(result).toHaveLength(1);
    expect(result[0].sets).toHaveLength(2);
    expect(result[0].sets[0].weightLevel).toBe(50);
    expect(result[0].sets[1].weightLevel).toBe(55);
  });

  it('includes workout day name for each log', async () => {
    const day = await storage.addWorkoutDay('Legs');
    await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-03-01'),
      createdAt: new Date('2024-03-01'),
    });

    const result = await historyService.getHistory();

    expect(result).toHaveLength(1);
    expect(result[0].workoutDayName).toBe('Legs');
  });

  it('shows "Unknown" for deleted workout day', async () => {
    const day = await storage.addWorkoutDay('Temp');
    await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-03-01'),
      createdAt: new Date('2024-03-01'),
    });
    await storage.deleteWorkoutDay(day.id);

    const result = await historyService.getHistory();

    expect(result).toHaveLength(1);
    expect(result[0].workoutDayName).toBe('Unknown');
  });

  it('filters by workout day', async () => {
    const push = await storage.addWorkoutDay('Push');
    const pull = await storage.addWorkoutDay('Pull');

    await storage.addWorkoutLog({
      workoutDayId: push.id,
      date: new Date('2024-04-01'),
      createdAt: new Date('2024-04-01'),
    });
    await storage.addWorkoutLog({
      workoutDayId: pull.id,
      date: new Date('2024-04-02'),
      createdAt: new Date('2024-04-02'),
    });
    await storage.addWorkoutLog({
      workoutDayId: push.id,
      date: new Date('2024-04-03'),
      createdAt: new Date('2024-04-03'),
    });

    const result = await historyService.filterByWorkoutDay(push.id);

    expect(result).toHaveLength(2);
    result.forEach((log) => {
      expect(log.workoutDayId).toBe(push.id);
      expect(log.workoutDayName).toBe('Push');
    });
  });

  it('filters by exercise', async () => {
    const day = await storage.addWorkoutDay('Push');
    const bench = await storage.addExercise({
      name: 'Bench Press',
      isCustom: false,
      createdAt: new Date(),
    });
    const flyes = await storage.addExercise({
      name: 'Flyes',
      isCustom: false,
      createdAt: new Date(),
    });

    const log1 = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-05-01'),
      createdAt: new Date('2024-05-01'),
    });
    const log2 = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: new Date('2024-05-02'),
      createdAt: new Date('2024-05-02'),
    });

    const now = new Date();
    // log1 has bench press sets
    await storage.addSet({
      workoutLogId: log1.id,
      exerciseId: bench.id,
      setNumber: 1,
      weightLevel: 60,
      reps: 10,
      createdAt: now,
      updatedAt: now,
    });
    // log2 has only flyes sets
    await storage.addSet({
      workoutLogId: log2.id,
      exerciseId: flyes.id,
      setNumber: 1,
      weightLevel: 15,
      reps: 12,
      createdAt: now,
      updatedAt: now,
    });

    const result = await historyService.filterByExercise(bench.id);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(log1.id);
    expect(result[0].sets.length).toBeGreaterThanOrEqual(1);
  });
});
