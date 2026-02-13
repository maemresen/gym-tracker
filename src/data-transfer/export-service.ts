import type { StorageAdapter } from '../storage/storage-adapter';
import type { ExportData } from '../models/export-schema';
import { SCHEMA_VERSION } from '../models/export-schema';

export class ExportService {
  constructor(private storage: StorageAdapter) {}

  async exportAll(): Promise<Blob> {
    const exportData = await this.storage.exportAll();
    return new Blob([JSON.stringify(exportData)], { type: 'application/json' });
  }

  async exportDateRange(startDate: Date, endDate: Date): Promise<Blob> {
    const logs = await this.storage.getWorkoutLogs({ startDate, endDate });

    if (logs.length === 0) {
      throw new Error('No workout data exists for the selected date range');
    }

    // Collect all sets from the filtered logs
    const allSets = (
      await Promise.all(logs.map((log) => this.storage.getSetsForLog(log.id)))
    ).flat();

    // Collect unique exercise IDs referenced by those sets
    const exerciseIds = new Set(allSets.map((s) => s.exerciseId));

    // Collect unique workout day IDs referenced by those logs
    const workoutDayIds = new Set(logs.map((l) => l.workoutDayId));

    // Fetch all exercises and workout days, then filter to only related ones
    const [allExercises, allWorkoutDays] = await Promise.all([
      this.storage.getExercises(),
      this.storage.getWorkoutDays(),
    ]);

    const exercises = allExercises.filter((e) => exerciseIds.has(e.id));
    const workoutDays = allWorkoutDays.filter((d) => workoutDayIds.has(d.id));

    // Collect related associations
    const associationSets = await Promise.all(
      [...workoutDayIds].map((dayId) => this.storage.getAssociationsForDay(dayId))
    );
    const allAssociations = associationSets.flat();
    // Only include associations for exercises that appear in the filtered sets
    const associations = allAssociations.filter((a) => exerciseIds.has(a.exerciseId));

    const exportData: ExportData = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        workoutDays: workoutDays,
        exercises: exercises,
        exerciseDayAssociations: associations,
        workoutLogs: logs,
        workoutSets: allSets,
      },
    };

    return new Blob([JSON.stringify(exportData)], { type: 'application/json' });
  }

  generateFilename(): string {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `gym-tracker-export-${yyyy}-${mm}-${dd}.json`;
  }

  async getExportData(): Promise<ExportData> {
    return this.storage.exportAll();
  }
}
