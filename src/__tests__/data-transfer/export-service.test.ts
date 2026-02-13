import { describe, it, expect, beforeEach } from 'vitest';
import { ExportService } from '../../data-transfer/export-service';
import { InMemoryStorageAdapter } from '../helpers/test-storage';
import { SCHEMA_VERSION } from '../../models/export-schema';
import type { ExportData } from '../../models/export-schema';

/** Read Blob text in jsdom where Blob.text() may not exist */
async function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('ExportService', () => {
  let storage: InMemoryStorageAdapter;
  let service: ExportService;

  beforeEach(() => {
    storage = new InMemoryStorageAdapter();
    service = new ExportService(storage);
  });

  describe('exportAll', () => {
    it('returns a valid JSON blob with all data', async () => {
      const day = await storage.addWorkoutDay('Push');
      const exercise = await storage.addExercise({
        name: 'Bench Press',
        isCustom: false,
        createdAt: new Date(),
      });
      const log = await storage.addWorkoutLog({
        workoutDayId: day.id,
        date: new Date(),
        createdAt: new Date(),
      });
      await storage.addSet({
        workoutLogId: log.id,
        exerciseId: exercise.id,
        setNumber: 1,
        weightLevel: 60,
        reps: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const blob = await service.exportAll();
      expect(blob).toBeInstanceOf(Blob);
      expect(blob.type).toBe('application/json');

      const text = await readBlob(blob);
      const parsed: ExportData = JSON.parse(text);

      expect(parsed.schemaVersion).toBe(SCHEMA_VERSION);
      expect(parsed.exportedAt).toBeDefined();
      expect(parsed.data.workoutDays).toHaveLength(1);
      expect(parsed.data.exercises).toHaveLength(1);
      expect(parsed.data.workoutLogs).toHaveLength(1);
      expect(parsed.data.workoutSets).toHaveLength(1);
    });

    it('returns valid JSON blob for empty storage', async () => {
      const blob = await service.exportAll();
      const text = await readBlob(blob);
      const parsed: ExportData = JSON.parse(text);

      expect(parsed.schemaVersion).toBe(SCHEMA_VERSION);
      expect(parsed.data.workoutDays).toHaveLength(0);
      expect(parsed.data.exercises).toHaveLength(0);
      expect(parsed.data.workoutLogs).toHaveLength(0);
      expect(parsed.data.workoutSets).toHaveLength(0);
    });
  });

  describe('exportDateRange', () => {
    it('filters logs by date range correctly', async () => {
      const day = await storage.addWorkoutDay('Pull');
      const exercise = await storage.addExercise({
        name: 'Pull Up',
        isCustom: false,
        createdAt: new Date(),
      });

      // Log inside range
      const inRangeDate = new Date('2024-06-15');
      const logIn = await storage.addWorkoutLog({
        workoutDayId: day.id,
        date: inRangeDate,
        createdAt: inRangeDate,
      });
      await storage.addSet({
        workoutLogId: logIn.id,
        exerciseId: exercise.id,
        setNumber: 1,
        weightLevel: 50,
        reps: 8,
        createdAt: inRangeDate,
        updatedAt: inRangeDate,
      });

      // Log outside range
      const outOfRangeDate = new Date('2024-01-01');
      const logOut = await storage.addWorkoutLog({
        workoutDayId: day.id,
        date: outOfRangeDate,
        createdAt: outOfRangeDate,
      });
      await storage.addSet({
        workoutLogId: logOut.id,
        exerciseId: exercise.id,
        setNumber: 1,
        weightLevel: 40,
        reps: 6,
        createdAt: outOfRangeDate,
        updatedAt: outOfRangeDate,
      });

      await storage.upsertAssociation(exercise.id, day.id);

      const blob = await service.exportDateRange(
        new Date('2024-06-01'),
        new Date('2024-06-30')
      );
      const text = await readBlob(blob);
      const parsed: ExportData = JSON.parse(text);

      expect(parsed.data.workoutLogs).toHaveLength(1);
      expect(parsed.data.workoutSets).toHaveLength(1);
      expect(parsed.data.exercises).toHaveLength(1);
      expect(parsed.data.workoutDays).toHaveLength(1);
      expect(parsed.data.exerciseDayAssociations).toHaveLength(1);
    });

    it('throws when no logs exist in the date range', async () => {
      await storage.addWorkoutDay('Legs');

      await expect(
        service.exportDateRange(new Date('2024-06-01'), new Date('2024-06-30'))
      ).rejects.toThrow('No workout data exists for the selected date range');
    });

    it('includes only related entities for the filtered logs', async () => {
      const pushDay = await storage.addWorkoutDay('Push');
      const pullDay = await storage.addWorkoutDay('Pull');
      const bench = await storage.addExercise({
        name: 'Bench Press',
        isCustom: false,
        createdAt: new Date(),
      });
      const pullUp = await storage.addExercise({
        name: 'Pull Up',
        isCustom: false,
        createdAt: new Date(),
      });

      // Push log in range
      const pushLog = await storage.addWorkoutLog({
        workoutDayId: pushDay.id,
        date: new Date('2024-06-15'),
        createdAt: new Date('2024-06-15'),
      });
      await storage.addSet({
        workoutLogId: pushLog.id,
        exerciseId: bench.id,
        setNumber: 1,
        weightLevel: 60,
        reps: 10,
        createdAt: new Date('2024-06-15'),
        updatedAt: new Date('2024-06-15'),
      });

      // Pull log outside range
      const pullLog = await storage.addWorkoutLog({
        workoutDayId: pullDay.id,
        date: new Date('2024-01-10'),
        createdAt: new Date('2024-01-10'),
      });
      await storage.addSet({
        workoutLogId: pullLog.id,
        exerciseId: pullUp.id,
        setNumber: 1,
        weightLevel: 0,
        reps: 12,
        createdAt: new Date('2024-01-10'),
        updatedAt: new Date('2024-01-10'),
      });

      const blob = await service.exportDateRange(
        new Date('2024-06-01'),
        new Date('2024-06-30')
      );
      const parsed: ExportData = JSON.parse(await readBlob(blob));

      // Only push-related entities should be included
      expect(parsed.data.workoutDays).toHaveLength(1);
      expect(parsed.data.workoutDays[0].name).toBe('Push');
      expect(parsed.data.exercises).toHaveLength(1);
      expect(parsed.data.exercises[0].name).toBe('Bench Press');
    });
  });

  describe('generateFilename', () => {
    it('matches the expected pattern gym-tracker-export-YYYY-MM-DD.json', () => {
      const filename = service.generateFilename();
      expect(filename).toMatch(/^gym-tracker-export-\d{4}-\d{2}-\d{2}\.json$/);
    });

    it('uses the current date', () => {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const expected = `gym-tracker-export-${yyyy}-${mm}-${dd}.json`;

      expect(service.generateFilename()).toBe(expected);
    });
  });

  describe('getExportData', () => {
    it('returns raw ExportData object', async () => {
      await storage.addWorkoutDay('Legs');

      const data = await service.getExportData();

      expect(data.schemaVersion).toBe(SCHEMA_VERSION);
      expect(data.data.workoutDays).toHaveLength(1);
      expect(data.data.workoutDays[0].name).toBe('Legs');
    });
  });
});
