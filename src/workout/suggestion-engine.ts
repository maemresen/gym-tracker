import type { StorageAdapter } from '../storage/storage-adapter';
import type { Exercise } from '../models/types';

export interface ExerciseSuggestion {
  exercise: Exercise;
  frequency: number;
}

export interface WeightRepSuggestion {
  sets: Array<{ setNumber: number; weightLevel: number; reps: number }>;
  previousDate: Date;
}

export class SuggestionEngine {
  constructor(private storage: StorageAdapter) {}

  async getExerciseSuggestions(workoutDayId: string): Promise<ExerciseSuggestion[]> {
    const associations = await this.storage.getAssociationsForDay(workoutDayId);

    // Sort by frequency descending
    associations.sort((a, b) => b.frequency - a.frequency);

    const exercises = await this.storage.getExercises();
    const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

    const suggestions: ExerciseSuggestion[] = [];
    for (const assoc of associations) {
      const exercise = exerciseMap.get(assoc.exerciseId);
      if (exercise) {
        suggestions.push({ exercise, frequency: assoc.frequency });
      }
    }

    return suggestions;
  }

  async getWeightRepSuggestion(exerciseId: string): Promise<WeightRepSuggestion | null> {
    const latestLog = await this.storage.getLatestLogForExercise(exerciseId);
    if (!latestLog) {
      return null;
    }

    const allSets = await this.storage.getSetsForLog(latestLog.id);
    const exerciseSets = allSets.filter((s) => s.exerciseId === exerciseId);

    return {
      sets: exerciseSets.map((s) => ({
        setNumber: s.setNumber,
        weightLevel: s.weightLevel,
        reps: s.reps,
      })),
      previousDate: latestLog.date,
    };
  }

  async searchExercises(query: string): Promise<Exercise[]> {
    const exercises = await this.storage.getExercises();
    const lowerQuery = query.toLowerCase();
    return exercises.filter((e) => e.name.toLowerCase().includes(lowerQuery));
  }
}
