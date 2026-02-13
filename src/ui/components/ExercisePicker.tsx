import { useState, useEffect, useCallback, useRef } from 'react';
import type { Exercise } from '../../models/types';
import type { StorageAdapter } from '../../storage/storage-adapter';
import { SuggestionEngine } from '../../workout/suggestion-engine';
import type { ExerciseSuggestion } from '../../workout/suggestion-engine';
import { validateExerciseName } from '../../models/validation';
import styles from './ExercisePicker.module.css';

export interface ExercisePickerProps {
  workoutDayId: string;
  storage: StorageAdapter;
  onSelectExercise: (exercise: Exercise) => void;
}

export default function ExercisePicker({ workoutDayId, storage, onSelectExercise }: ExercisePickerProps) {
  const [suggestions, setSuggestions] = useState<ExerciseSuggestion[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Exercise[]>([]);
  const [customName, setCustomName] = useState('');
  const [addError, setAddError] = useState('');
  const [loading, setLoading] = useState(true);

  const engineRef = useRef<SuggestionEngine | null>(null);

  // Create engine once
  if (!engineRef.current) {
    engineRef.current = new SuggestionEngine(storage);
  }
  const engine = engineRef.current;

  // Load suggestions for the workout day
  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const result = await engine.getExerciseSuggestions(workoutDayId);
      setSuggestions(result);
    } finally {
      setLoading(false);
    }
  }, [engine, workoutDayId]);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  // Search exercises when query changes
  useEffect(() => {
    if (searchQuery.trim().length === 0) {
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    engine.searchExercises(searchQuery).then((results) => {
      if (!cancelled) setSearchResults(results);
    });
    return () => { cancelled = true; };
  }, [engine, searchQuery]);

  // Add a custom exercise
  const handleAddCustom = async () => {
    const trimmed = customName.trim();
    const validation = validateExerciseName(trimmed);
    if (!validation.valid) {
      setAddError(validation.errors[0]);
      return;
    }

    try {
      const exercise = await storage.addExercise({
        name: trimmed,
        isCustom: true,
        createdAt: new Date(),
      });
      setCustomName('');
      setAddError('');
      onSelectExercise(exercise);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to add exercise';
      setAddError(message);
    }
  };

  const handleAddKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleAddCustom();
    }
  };

  // Determine what to display
  const isSearching = searchQuery.trim().length > 0;
  const hasSuggestions = suggestions.length > 0;

  return (
    <div className={styles.picker}>
      {/* Search input */}
      <input
        type="text"
        className={styles.searchInput}
        placeholder="Search exercises…"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        aria-label="Search exercises"
      />

      {/* Suggestion / search results list */}
      {!loading && !isSearching && !hasSuggestions && (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon} aria-hidden="true">💪</div>
          <p className={styles.emptyText}>
            No exercise history for this day yet. Add an exercise below to get started.
          </p>
        </div>
      )}

      {!isSearching && hasSuggestions && (
        <div className={styles.list} role="list" aria-label="Exercise suggestions">
          {suggestions.map((s) => (
            <button
              key={s.exercise.id}
              className={styles.exerciseBtn}
              onClick={() => onSelectExercise(s.exercise)}
              role="listitem"
            >
              <span className={styles.exerciseName}>{s.exercise.name}</span>
              <span className={styles.frequency}>{s.frequency}×</span>
            </button>
          ))}
        </div>
      )}

      {isSearching && (
        <div className={styles.list} role="list" aria-label="Search results">
          {searchResults.length === 0 ? (
            <p className={styles.emptyText}>No exercises match "{searchQuery}"</p>
          ) : (
            searchResults.map((ex) => (
              <button
                key={ex.id}
                className={styles.exerciseBtn}
                onClick={() => onSelectExercise(ex)}
                role="listitem"
              >
                <span className={styles.exerciseName}>{ex.name}</span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Add custom exercise */}
      <div className={styles.addSection}>
        <input
          type="text"
          className={`${styles.addInput}${addError ? ` ${styles.inputError}` : ''}`}
          placeholder="New exercise name"
          value={customName}
          onChange={(e) => {
            setCustomName(e.target.value);
            if (addError) setAddError('');
          }}
          onKeyDown={handleAddKeyDown}
          aria-label="New exercise name"
        />
        <button
          className={styles.addBtn}
          onClick={handleAddCustom}
          aria-label="Add exercise"
        >
          Add
        </button>
      </div>

      {addError && (
        <p className={styles.errorMsg} role="alert">{addError}</p>
      )}
    </div>
  );
}
