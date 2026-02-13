import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  arbUuid,
  arbPositiveNumber,
  arbPositiveInteger,
  arbDate,
  arbWorkoutDay,
  arbExercise,
  arbExerciseDayAssociation,
  arbWorkoutSet,
  arbExportData,
  arbInvalidExportData,
} from './arbitraries';
import { SCHEMA_VERSION } from '../../models/export-schema';

describe('arbitraries smoke tests', () => {
  it('arbUuid generates non-empty strings', () => {
    fc.assert(fc.property(arbUuid(), (id) => {
      expect(typeof id).toBe('string');
      expect(id.length).toBeGreaterThan(0);
    }), { numRuns: 10 });
  });

  it('arbPositiveNumber generates values > 0', () => {
    fc.assert(fc.property(arbPositiveNumber(), (n) => {
      expect(n).toBeGreaterThan(0);
      expect(Number.isFinite(n)).toBe(true);
    }), { numRuns: 50 });
  });

  it('arbPositiveInteger generates integers > 0', () => {
    fc.assert(fc.property(arbPositiveInteger(), (n) => {
      expect(n).toBeGreaterThan(0);
      expect(Number.isInteger(n)).toBe(true);
    }), { numRuns: 50 });
  });

  it('arbDate generates valid Date objects', () => {
    fc.assert(fc.property(arbDate(), (d) => {
      expect(d).toBeInstanceOf(Date);
      expect(d.getTime()).not.toBeNaN();
    }), { numRuns: 20 });
  });

  it('arbWorkoutDay generates valid WorkoutDay objects', () => {
    fc.assert(fc.property(arbWorkoutDay(), (day) => {
      expect(day.id).toBeTruthy();
      expect(day.name.trim().length).toBeGreaterThan(0);
      expect(day.createdAt).toBeInstanceOf(Date);
      expect(day.updatedAt).toBeInstanceOf(Date);
    }), { numRuns: 20 });
  });

  it('arbExercise generates valid Exercise objects', () => {
    fc.assert(fc.property(arbExercise(), (ex) => {
      expect(ex.id).toBeTruthy();
      expect(ex.name.trim().length).toBeGreaterThan(0);
      expect(typeof ex.isCustom).toBe('boolean');
      expect(ex.createdAt).toBeInstanceOf(Date);
    }), { numRuns: 20 });
  });

  it('arbExerciseDayAssociation generates valid associations', () => {
    fc.assert(fc.property(arbExerciseDayAssociation(), (assoc) => {
      expect(assoc.id).toBeTruthy();
      expect(assoc.exerciseId).toBeTruthy();
      expect(assoc.workoutDayId).toBeTruthy();
      expect(assoc.frequency).toBeGreaterThanOrEqual(1);
      expect(assoc.lastUsedAt).toBeInstanceOf(Date);
    }), { numRuns: 20 });
  });

  it('arbWorkoutSet generates valid WorkoutSet objects', () => {
    fc.assert(fc.property(arbWorkoutSet(), (set) => {
      expect(set.id).toBeTruthy();
      expect(set.workoutLogId).toBeTruthy();
      expect(set.exerciseId).toBeTruthy();
      expect(set.setNumber).toBeGreaterThanOrEqual(1);
      expect(set.weightLevel).toBeGreaterThan(0);
      expect(set.reps).toBeGreaterThan(0);
      expect(set.createdAt).toBeInstanceOf(Date);
      expect(set.updatedAt).toBeInstanceOf(Date);
    }), { numRuns: 20 });
  });

  it('arbExportData generates valid ExportData with consistent FKs', () => {
    fc.assert(fc.property(arbExportData(), (data) => {
      expect(data.schemaVersion).toBe(SCHEMA_VERSION);
      expect(data.data.workoutDays.length).toBeGreaterThanOrEqual(1);
      expect(data.data.exercises.length).toBeGreaterThanOrEqual(1);

      const dayIds = new Set(data.data.workoutDays.map((d) => d.id));
      const exerciseIds = new Set(data.data.exercises.map((e) => e.id));
      const logIds = new Set(data.data.workoutLogs.map((l) => l.id));

      // FK integrity: associations reference valid days and exercises
      for (const assoc of data.data.exerciseDayAssociations) {
        expect(dayIds.has(assoc.workoutDayId)).toBe(true);
        expect(exerciseIds.has(assoc.exerciseId)).toBe(true);
      }

      // FK integrity: logs reference valid days
      for (const log of data.data.workoutLogs) {
        expect(dayIds.has(log.workoutDayId)).toBe(true);
      }

      // FK integrity: sets reference valid logs and exercises
      for (const set of data.data.workoutSets) {
        expect(logIds.has(set.workoutLogId)).toBe(true);
        expect(exerciseIds.has(set.exerciseId)).toBe(true);
      }
    }), { numRuns: 20 });
  });

  it('arbInvalidExportData generates values that are not valid ExportData', () => {
    fc.assert(fc.property(arbInvalidExportData(), (invalid) => {
      // At least one of these should be true for invalid data
      const isNotObject = typeof invalid !== 'object' || invalid === null;
      const missingVersion = typeof invalid === 'object' && invalid !== null && !('schemaVersion' in invalid && typeof (invalid as Record<string, unknown>).schemaVersion === 'string');
      const wrongVersion = typeof invalid === 'object' && invalid !== null && 'schemaVersion' in invalid && (invalid as Record<string, unknown>).schemaVersion !== SCHEMA_VERSION;
      const missingData = typeof invalid === 'object' && invalid !== null && !('data' in invalid);
      const isString = typeof invalid === 'string';

      expect(isNotObject || missingVersion || wrongVersion || missingData || isString).toBe(true);
    }), { numRuns: 50 });
  });
});
