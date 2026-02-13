import { describe, it, expect, beforeEach } from 'vitest';
import { ImportService } from '../../data-transfer/import-service';
import { InMemoryStorageAdapter } from '../helpers/test-storage';
import { SCHEMA_VERSION } from '../../models/export-schema';
import type { ExportData } from '../../models/export-schema';

function makeFile(content: string, name = 'backup.json'): File {
  return new File([content], name, { type: 'application/json' });
}

function makeExportData(overrides?: Partial<ExportData>): ExportData {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      workoutDays: [],
      exercises: [],
      exerciseDayAssociations: [],
      workoutLogs: [],
      workoutSets: [],
    },
    ...overrides,
  };
}

describe('ImportService', () => {
  let storage: InMemoryStorageAdapter;
  let service: ImportService;

  beforeEach(() => {
    storage = new InMemoryStorageAdapter();
    service = new ImportService(storage);
  });

  describe('validateImportFile', () => {
    it('accepts a valid export file', async () => {
      const data = makeExportData();
      const file = makeFile(JSON.stringify(data));

      const result = await service.validateImportFile(file);

      expect(result.valid).toBe(true);
      expect(result.schemaVersion).toBe(SCHEMA_VERSION);
      expect(result.errors).toHaveLength(0);
    });

    it('rejects non-JSON content', async () => {
      const file = makeFile('this is not json');

      const result = await service.validateImportFile(file);

      expect(result.valid).toBe(false);
      expect(result.schemaVersion).toBeNull();
      expect(result.errors).toContain('File is not valid JSON');
    });

    it('rejects JSON without schemaVersion', async () => {
      const file = makeFile(JSON.stringify({ data: {} }));

      const result = await service.validateImportFile(file);

      expect(result.valid).toBe(false);
      expect(result.schemaVersion).toBeNull();
      expect(result.errors[0]).toContain('schemaVersion');
    });

    it('rejects unrecognized schemaVersion', async () => {
      const file = makeFile(JSON.stringify({ schemaVersion: '99.0.0', data: {} }));

      const result = await service.validateImportFile(file);

      expect(result.valid).toBe(false);
      expect(result.schemaVersion).toBe('99.0.0');
      expect(result.errors[0]).toContain('Unrecognized schema version');
    });

    it('rejects JSON array', async () => {
      const file = makeFile(JSON.stringify([1, 2, 3]));

      const result = await service.validateImportFile(file);

      expect(result.valid).toBe(false);
      expect(result.schemaVersion).toBeNull();
    });

    it('rejects when data field is missing', async () => {
      const file = makeFile(JSON.stringify({ schemaVersion: SCHEMA_VERSION }));

      const result = await service.validateImportFile(file);

      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('data');
    });
  });

  describe('importFromFile', () => {
    it('returns failure for invalid files', async () => {
      const file = makeFile('not json');

      const result = await service.importFromFile(file);

      expect(result.success).toBe(false);
      expect(result.recordsImported).toBe(0);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('imports data into empty storage', async () => {
      const now = new Date();
      const data = makeExportData({
        data: {
          workoutDays: [{ id: 'wd-1', name: 'Push', createdAt: now, updatedAt: now }],
          exercises: [{ id: 'ex-1', name: 'Bench Press', isCustom: false, createdAt: now }],
          exerciseDayAssociations: [],
          workoutLogs: [],
          workoutSets: [],
        },
      });
      const file = makeFile(JSON.stringify(data));

      const result = await service.importFromFile(file);

      expect(result.success).toBe(true);
      expect(result.recordsImported).toBe(2);
      expect(result.duplicatesSkipped).toBe(0);

      const days = await storage.getWorkoutDays();
      expect(days).toHaveLength(1);
      expect(days[0].name).toBe('Push');

      const exercises = await storage.getExercises();
      expect(exercises).toHaveLength(1);
      expect(exercises[0].name).toBe('Bench Press');
    });

    it('skips duplicates when merging by id', async () => {
      const now = new Date();
      const existingDay = await storage.addWorkoutDay('Push');

      const data = makeExportData({
        data: {
          workoutDays: [
            { id: existingDay.id, name: 'Push', createdAt: now, updatedAt: now },
            { id: 'wd-new', name: 'Pull', createdAt: now, updatedAt: now },
          ],
          exercises: [],
          exerciseDayAssociations: [],
          workoutLogs: [],
          workoutSets: [],
        },
      });
      const file = makeFile(JSON.stringify(data));

      const result = await service.importFromFile(file);

      expect(result.success).toBe(true);
      expect(result.recordsImported).toBe(1);
      expect(result.duplicatesSkipped).toBe(1);

      const days = await storage.getWorkoutDays();
      expect(days).toHaveLength(2);
    });

    it('does not corrupt existing data on invalid import', async () => {
      await storage.addWorkoutDay('Legs');
      const file = makeFile('{ broken json');

      const result = await service.importFromFile(file);

      expect(result.success).toBe(false);
      const days = await storage.getWorkoutDays();
      expect(days).toHaveLength(1);
      expect(days[0].name).toBe('Legs');
    });

    it('imports all entity types', async () => {
      const now = new Date();
      const data = makeExportData({
        data: {
          workoutDays: [{ id: 'wd-1', name: 'Push', createdAt: now, updatedAt: now }],
          exercises: [{ id: 'ex-1', name: 'Bench', isCustom: false, createdAt: now }],
          exerciseDayAssociations: [{
            id: 'eda-1', exerciseId: 'ex-1', workoutDayId: 'wd-1', frequency: 3, lastUsedAt: now,
          }],
          workoutLogs: [{ id: 'wl-1', workoutDayId: 'wd-1', date: now, createdAt: now }],
          workoutSets: [{
            id: 'ws-1', workoutLogId: 'wl-1', exerciseId: 'ex-1',
            setNumber: 1, weightLevel: 60, reps: 10, createdAt: now, updatedAt: now,
          }],
        },
      });
      const file = makeFile(JSON.stringify(data));

      const result = await service.importFromFile(file);

      expect(result.success).toBe(true);
      expect(result.recordsImported).toBe(5);
    });

    it('returns failure for unrecognized schema version', async () => {
      const file = makeFile(JSON.stringify({
        schemaVersion: '0.0.1',
        exportedAt: new Date().toISOString(),
        data: { workoutDays: [], exercises: [], exerciseDayAssociations: [], workoutLogs: [], workoutSets: [] },
      }));

      const result = await service.importFromFile(file);

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Unrecognized schema version');
    });
  });
});
