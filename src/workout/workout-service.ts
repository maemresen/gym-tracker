import type { StorageAdapter } from '../storage/storage-adapter';
import type { WorkoutLog, WorkoutSet, SetInput } from '../models/types';
import { validateSetInput } from '../models/validation';

export class WorkoutService {
  constructor(private storage: StorageAdapter) {}

  async startWorkout(workoutDayId: string): Promise<WorkoutLog> {
    const now = new Date();
    return this.storage.addWorkoutLog({
      workoutDayId,
      date: now,
      createdAt: now,
    });
  }

  async addSetToWorkout(logId: string, input: SetInput): Promise<WorkoutSet> {
    const validation = validateSetInput(input.weightLevel, input.reps);
    if (!validation.valid) {
      throw new Error(validation.errors.join('; '));
    }

    const now = new Date();
    const set = await this.storage.addSet({
      workoutLogId: logId,
      exerciseId: input.exerciseId,
      setNumber: input.setNumber,
      weightLevel: input.weightLevel,
      reps: input.reps,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    });

    // Retrieve the log to get the workoutDayId for the association
    const logs = await this.storage.getWorkoutLogs();
    const log = logs.find((l) => l.id === logId);
    if (log) {
      await this.storage.upsertAssociation(input.exerciseId, log.workoutDayId);
    }

    return set;
  }

  async updateSet(setId: string, data: Partial<SetInput>): Promise<void> {
    if (data.weightLevel !== undefined || data.reps !== undefined) {
      const weight = data.weightLevel ?? 1; // placeholder if not provided
      const reps = data.reps ?? 1;          // placeholder if not provided

      if (data.weightLevel !== undefined) {
        const wResult = validateSetInput(data.weightLevel, 1);
        if (!wResult.valid) {
          const weightErrors = wResult.errors.filter((e) => e.toLowerCase().includes('weight'));
          if (weightErrors.length > 0) throw new Error(weightErrors.join('; '));
        }
      }

      if (data.reps !== undefined) {
        const rResult = validateSetInput(1, data.reps);
        if (!rResult.valid) {
          const repErrors = rResult.errors.filter((e) => e.toLowerCase().includes('rep'));
          if (repErrors.length > 0) throw new Error(repErrors.join('; '));
        }
      }
    }

    const updateData: Partial<WorkoutSet> = { updatedAt: new Date() };
    if (data.weightLevel !== undefined) updateData.weightLevel = data.weightLevel;
    if (data.reps !== undefined) updateData.reps = data.reps;
    if (data.notes !== undefined) updateData.notes = data.notes;

    await this.storage.updateSet(setId, updateData);
  }

  async deleteSet(setId: string): Promise<void> {
    await this.storage.deleteSet(setId);
  }

  async completeWorkout(logId: string): Promise<void> {
    await this.storage.updateWorkoutLog(logId, { completedAt: new Date() });
  }
}
