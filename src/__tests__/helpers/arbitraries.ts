import fc from 'fast-check';
import type {
  WorkoutDay,
  Exercise,
  ExerciseDayAssociation,
  WorkoutLog,
  WorkoutSet,
} from '../../models/types';
import type { ExportData } from '../../models/export-schema';
import { SCHEMA_VERSION } from '../../models/export-schema';

// --- Primitive arbitraries ---

export function arbUuid(): fc.Arbitrary<string> {
  return fc.uuid();
}

export function arbPositiveNumber(): fc.Arbitrary<number> {
  return fc.double({ min: 0.1, max: 999, noNaN: true, noDefaultInfinity: true })
    .map((n) => Math.round(n * 10) / 10); // 1 decimal place
}

export function arbPositiveInteger(): fc.Arbitrary<number> {
  return fc.integer({ min: 1, max: 999 });
}

export function arbDate(): fc.Arbitrary<Date> {
  // Reasonable date range: 2020-01-01 to 2030-12-31
  const min = new Date('2020-01-01').getTime();
  const max = new Date('2030-12-31').getTime();
  return fc.integer({ min, max }).map((ts) => new Date(ts));
}

// --- Domain arbitraries ---

export function arbWorkoutDay(): fc.Arbitrary<WorkoutDay> {
  return fc.record({
    id: arbUuid(),
    name: fc.string({ minLength: 1, maxLength: 50 }).filter((s) => s.trim().length > 0),
    createdAt: arbDate(),
    updatedAt: arbDate(),
  });
}

export function arbExercise(): fc.Arbitrary<Exercise> {
  return fc.record({
    id: arbUuid(),
    name: fc.string({ minLength: 1, maxLength: 80 }).filter((s) => s.trim().length > 0),
    isCustom: fc.boolean(),
    createdAt: arbDate(),
  });
}

export function arbExerciseDayAssociation(): fc.Arbitrary<ExerciseDayAssociation> {
  return fc.record({
    id: arbUuid(),
    exerciseId: arbUuid(),
    workoutDayId: arbUuid(),
    frequency: fc.integer({ min: 1, max: 500 }),
    lastUsedAt: arbDate(),
  });
}

export function arbWorkoutSet(): fc.Arbitrary<WorkoutSet> {
  return fc.record({
    id: arbUuid(),
    workoutLogId: arbUuid(),
    exerciseId: arbUuid(),
    setNumber: fc.integer({ min: 1, max: 20 }),
    weightLevel: arbPositiveNumber(),
    reps: arbPositiveInteger(),
    notes: fc.option(fc.string({ maxLength: 200 }), { nil: undefined }),
    createdAt: arbDate(),
    updatedAt: arbDate(),
  });
}

export function arbExportData(): fc.Arbitrary<ExportData> {
  // Generate consistent data where FK references are valid
  return fc.record({
    workoutDays: fc.array(arbWorkoutDay(), { minLength: 1, maxLength: 5 }),
    exercises: fc.array(arbExercise(), { minLength: 1, maxLength: 5 }),
  }).chain(({ workoutDays, exercises }) => {
    const workoutDayIds = workoutDays.map((d) => d.id);
    const exerciseIds = exercises.map((e) => e.id);

    const arbAssoc = fc.record({
      id: arbUuid(),
      exerciseId: fc.constantFrom(...exerciseIds),
      workoutDayId: fc.constantFrom(...workoutDayIds),
      frequency: fc.integer({ min: 1, max: 500 }),
      lastUsedAt: arbDate(),
    }) as fc.Arbitrary<ExerciseDayAssociation>;

    const arbLog = fc.record({
      id: arbUuid(),
      workoutDayId: fc.constantFrom(...workoutDayIds),
      date: arbDate(),
      createdAt: arbDate(),
      completedAt: fc.option(arbDate(), { nil: undefined }),
    }) as fc.Arbitrary<WorkoutLog>;

    return fc.record({
      associations: fc.array(arbAssoc, { maxLength: 5 }),
      logs: fc.array(arbLog, { minLength: 1, maxLength: 5 }),
    }).chain(({ associations, logs }) => {
      const logIds = logs.map((l) => l.id);

      const arbSet = fc.record({
        id: arbUuid(),
        workoutLogId: fc.constantFrom(...logIds),
        exerciseId: fc.constantFrom(...exerciseIds),
        setNumber: fc.integer({ min: 1, max: 20 }),
        weightLevel: arbPositiveNumber(),
        reps: arbPositiveInteger(),
        notes: fc.option(fc.string({ maxLength: 200 }), { nil: undefined }),
        createdAt: arbDate(),
        updatedAt: arbDate(),
      }) as fc.Arbitrary<WorkoutSet>;

      return fc.record({
        sets: fc.array(arbSet, { maxLength: 10 }),
      }).map(({ sets }) => ({
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        data: {
          workoutDays,
          exercises,
          exerciseDayAssociations: associations,
          workoutLogs: logs,
          workoutSets: sets,
        },
      }));
    });
  });
}

export function arbInvalidExportData(): fc.Arbitrary<unknown> {
  return fc.oneof(
    // Missing schemaVersion
    fc.record({
      exportedAt: fc.string(),
      data: fc.record({
        workoutDays: fc.constant([]),
        exercises: fc.constant([]),
        exerciseDayAssociations: fc.constant([]),
        workoutLogs: fc.constant([]),
        workoutSets: fc.constant([]),
      }),
    }),
    // Invalid schemaVersion type
    fc.record({
      schemaVersion: fc.oneof(
        fc.integer(),
        fc.boolean(),
        fc.constant(null),
      ),
      exportedAt: fc.string(),
      data: fc.constant({}),
    }),
    // Unrecognized schemaVersion string
    fc.record({
      schemaVersion: fc.string({ minLength: 1 }).filter((s) => s !== SCHEMA_VERSION),
      exportedAt: fc.string(),
      data: fc.record({
        workoutDays: fc.constant([]),
        exercises: fc.constant([]),
        exerciseDayAssociations: fc.constant([]),
        workoutLogs: fc.constant([]),
        workoutSets: fc.constant([]),
      }),
    }),
    // Not an object at all
    fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.constant(undefined)),
    // Missing data field
    fc.record({
      schemaVersion: fc.constant(SCHEMA_VERSION),
      exportedAt: fc.string(),
    }),
    // Invalid JSON string (for file-level testing)
    fc.string().filter((s) => {
      try { JSON.parse(s); return false; } catch { return true; }
    }),
  );
}
