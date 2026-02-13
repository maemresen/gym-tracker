import { useState, useEffect, useCallback, useRef } from 'react';
import type { WorkoutSet } from '../../models/types';
import type { StorageAdapter } from '../../storage/storage-adapter';
import { WorkoutService } from '../../workout/workout-service';
import { validateSetInput } from '../../models/validation';
import styles from './SetLogger.module.css';

export interface SetLoggerProps {
  workoutLogId: string;
  exerciseId: string;
  exerciseName: string;
  storage: StorageAdapter;
  onSetChange?: () => void;
}

interface EditState {
  setId: string;
  weightLevel: string;
  reps: string;
  notes: string;
}

export default function SetLogger({
  workoutLogId,
  exerciseId,
  exerciseName,
  storage,
  onSetChange,
}: SetLoggerProps) {
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [weightLevel, setWeightLevel] = useState('');
  const [reps, setReps] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [editState, setEditState] = useState<EditState | null>(null);
  const [editError, setEditError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const serviceRef = useRef<WorkoutService | null>(null);
  if (!serviceRef.current) {
    serviceRef.current = new WorkoutService(storage);
  }
  const service = serviceRef.current;

  // Load sets for this exercise in this workout log
  const loadSets = useCallback(async () => {
    const allSets = await storage.getSetsForLog(workoutLogId);
    const exerciseSets = allSets
      .filter((s) => s.exerciseId === exerciseId)
      .sort((a, b) => a.setNumber - b.setNumber);
    setSets(exerciseSets);
  }, [storage, workoutLogId, exerciseId]);

  useEffect(() => {
    loadSets();
  }, [loadSets]);

  // Compute next set number: max existing + 1, preserving gaps from deletions (Req 4.8)
  const nextSetNumber = sets.length === 0
    ? 1
    : Math.max(...sets.map((s) => s.setNumber)) + 1;

  const handleAddSet = async () => {
    setError('');
    const w = parseFloat(weightLevel);
    const r = parseInt(reps, 10);

    const validation = validateSetInput(w, r);
    if (!validation.valid) {
      setError(validation.errors.join('; '));
      return;
    }

    setSubmitting(true);
    try {
      await service.addSetToWorkout(workoutLogId, {
        exerciseId,
        weightLevel: w,
        reps: r,
        setNumber: nextSetNumber,
        notes: notes.trim() || undefined,
      });
      setWeightLevel('');
      setReps('');
      setNotes('');
      await loadSets();
      onSetChange?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to add set';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSet = async (setId: string) => {
    try {
      await service.deleteSet(setId);
      await loadSets();
      onSetChange?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to delete set';
      setError(message);
    }
  };

  const startEdit = (set: WorkoutSet) => {
    setEditError('');
    setEditState({
      setId: set.id,
      weightLevel: String(set.weightLevel),
      reps: String(set.reps),
      notes: set.notes ?? '',
    });
  };

  const cancelEdit = () => {
    setEditState(null);
    setEditError('');
  };

  const saveEdit = async () => {
    if (!editState) return;
    setEditError('');

    const w = parseFloat(editState.weightLevel);
    const r = parseInt(editState.reps, 10);

    const validation = validateSetInput(w, r);
    if (!validation.valid) {
      setEditError(validation.errors.join('; '));
      return;
    }

    try {
      await service.updateSet(editState.setId, {
        weightLevel: w,
        reps: r,
        notes: editState.notes.trim() || undefined,
      });
      setEditState(null);
      await loadSets();
      onSetChange?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update set';
      setEditError(message);
    }
  };

  const handleFormKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddSet();
    }
  };

  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveEdit();
    } else if (e.key === 'Escape') {
      cancelEdit();
    }
  };

  return (
    <div className={styles.logger}>
      <div className={styles.header}>
        <h3 className={styles.title}>{exerciseName} — Sets</h3>
      </div>

      {/* Logged sets */}
      {sets.length > 0 && (
        <div className={styles.setList} role="list" aria-label={`Sets for ${exerciseName}`}>
          {sets.map((set) =>
            editState?.setId === set.id ? (
              /* Inline edit mode */
              <div key={set.id} className={styles.setRow} role="listitem">
                <span className={styles.setNumber}>Set {set.setNumber}</span>
                <div className={styles.editInputGroup}>
                  <input
                    type="number"
                    className={styles.editInput}
                    value={editState.weightLevel}
                    onChange={(e) => setEditState({ ...editState, weightLevel: e.target.value })}
                    onKeyDown={handleEditKeyDown}
                    aria-label="Edit weight level"
                    inputMode="decimal"
                  />
                </div>
                <span className={styles.separator} aria-hidden="true">×</span>
                <div className={styles.editInputGroup}>
                  <input
                    type="number"
                    className={styles.editInput}
                    value={editState.reps}
                    onChange={(e) => setEditState({ ...editState, reps: e.target.value })}
                    onKeyDown={handleEditKeyDown}
                    aria-label="Edit reps"
                    inputMode="numeric"
                  />
                </div>
                <div className={styles.setActions}>
                  <button className={styles.saveBtn} onClick={saveEdit} aria-label="Save edit">
                    ✓
                  </button>
                  <button className={styles.cancelBtn} onClick={cancelEdit} aria-label="Cancel edit">
                    ✕
                  </button>
                </div>
              </div>
            ) : (
              /* Display mode */
              <div key={set.id} className={styles.setRow} role="listitem">
                <span className={styles.setNumber}>Set {set.setNumber}</span>
                <span className={styles.setDetail}>
                  <span className={styles.value}>{set.weightLevel}</span>
                  <span className={styles.label}> lvl</span>
                  <span className={styles.separator} aria-hidden="true"> × </span>
                  <span className={styles.value}>{set.reps}</span>
                  <span className={styles.label}> reps</span>
                  {set.notes && <span className={styles.setNotes}>— {set.notes}</span>}
                </span>
                <div className={styles.setActions}>
                  <button
                    className={styles.editBtn}
                    onClick={() => startEdit(set)}
                    aria-label={`Edit set ${set.setNumber}`}
                  >
                    ✎
                  </button>
                  <button
                    className={styles.deleteBtn}
                    onClick={() => handleDeleteSet(set.id)}
                    aria-label={`Delete set ${set.setNumber}`}
                  >
                    ✕
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {editError && (
        <p className={styles.errorMsg} role="alert">{editError}</p>
      )}

      {sets.length === 0 && (
        <div className={styles.emptyState}>
          <p className={styles.emptyText}>No sets logged yet. Add your first set below.</p>
        </div>
      )}

      {/* Add set form */}
      <div className={styles.form} onKeyDown={handleFormKeyDown}>
        <div className={styles.inputRow}>
          <div className={styles.inputGroup}>
            <span className={styles.inputLabel}>Weight (Set {nextSetNumber})</span>
            <input
              type="number"
              className={`${styles.input}${error ? ` ${styles.inputError}` : ''}`}
              placeholder="Weight lvl"
              value={weightLevel}
              onChange={(e) => {
                setWeightLevel(e.target.value);
                if (error) setError('');
              }}
              aria-label="Weight level"
              inputMode="decimal"
            />
          </div>
          <div className={styles.inputGroup}>
            <span className={styles.inputLabel}>Reps</span>
            <input
              type="number"
              className={`${styles.input}${error ? ` ${styles.inputError}` : ''}`}
              placeholder="Reps"
              value={reps}
              onChange={(e) => {
                setReps(e.target.value);
                if (error) setError('');
              }}
              aria-label="Rep count"
              inputMode="numeric"
            />
          </div>
        </div>
        <input
          type="text"
          className={styles.notesInput}
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-label="Set notes"
        />
        <button
          className={styles.addBtn}
          onClick={handleAddSet}
          disabled={submitting}
          aria-label="Add set"
        >
          {submitting ? 'Adding…' : 'Add Set'}
        </button>
      </div>

      {error && (
        <p className={styles.errorMsg} role="alert">{error}</p>
      )}
    </div>
  );
}
