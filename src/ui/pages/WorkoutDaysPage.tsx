import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { WorkoutDay } from '../../models/types';
import type { StorageAdapter } from '../../storage/storage-adapter';
import { createStorageAdapter } from '../../storage/storage-factory';
import { validateWorkoutDayName } from '../../models/validation';
import styles from './WorkoutDaysPage.module.css';

export default function WorkoutDaysPage() {
  const [storage, setStorage] = useState<StorageAdapter | null>(null);
  const [days, setDays] = useState<WorkoutDay[]>([]);
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState('');
  const [deletingDay, setDeletingDay] = useState<WorkoutDay | null>(null);

  const editInputRef = useRef<HTMLInputElement>(null);
  const createInputRef = useRef<HTMLInputElement>(null);

  // Initialize storage adapter
  useEffect(() => {
    let cancelled = false;
    createStorageAdapter().then((adapter) => {
      if (!cancelled) setStorage(adapter);
    });
    return () => { cancelled = true; };
  }, []);

  // Load workout days whenever storage is ready
  const loadDays = useCallback(async () => {
    if (!storage) return;
    const result = await storage.getWorkoutDays();
    setDays(result);
  }, [storage]);

  useEffect(() => {
    loadDays();
  }, [loadDays]);

  // Focus edit input when entering edit mode
  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  // --- Create ---
  const handleCreate = async () => {
    if (!storage) return;

    const trimmed = newName.trim();
    const validation = validateWorkoutDayName(trimmed);
    if (!validation.valid) {
      setCreateError(validation.errors[0]);
      return;
    }

    try {
      await storage.addWorkoutDay(trimmed);
      setNewName('');
      setCreateError('');
      await loadDays();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create workout day';
      setCreateError(message);
    }
  };

  const handleCreateKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleCreate();
    }
  };

  // --- Edit ---
  const startEdit = (day: WorkoutDay) => {
    setEditingId(day.id);
    setEditName(day.name);
    setEditError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName('');
    setEditError('');
  };

  const saveEdit = async () => {
    if (!storage || !editingId) return;

    const trimmed = editName.trim();
    const validation = validateWorkoutDayName(trimmed);
    if (!validation.valid) {
      setEditError(validation.errors[0]);
      return;
    }

    // If name unchanged, just cancel
    const current = days.find((d) => d.id === editingId);
    if (current && current.name === trimmed) {
      cancelEdit();
      return;
    }

    try {
      await storage.updateWorkoutDay(editingId, trimmed);
      cancelEdit();
      await loadDays();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to rename workout day';
      setEditError(message);
    }
  };

  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      saveEdit();
    } else if (e.key === 'Escape') {
      cancelEdit();
    }
  };

  // --- Delete ---
  const confirmDelete = async () => {
    if (!storage || !deletingDay) return;

    try {
      await storage.deleteWorkoutDay(deletingDay.id);
      setDeletingDay(null);
      await loadDays();
    } catch {
      setDeletingDay(null);
    }
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Workout Days</h1>

      {/* Create new workout day */}
      <div className={styles.createForm}>
        <input
          ref={createInputRef}
          type="text"
          className={`${styles.nameInput}${createError ? ` ${styles.inputError}` : ''}`}
          placeholder="New workout day name"
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            if (createError) setCreateError('');
          }}
          onKeyDown={handleCreateKeyDown}
          aria-label="New workout day name"
        />
        <button
          className={styles.addBtn}
          onClick={handleCreate}
          disabled={!storage}
          aria-label="Add workout day"
        >
          Add
        </button>
      </div>

      {createError && (
        <p className={styles.errorMsg} role="alert">{createError}</p>
      )}

      {/* Workout day list */}
      {days.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon} aria-hidden="true">🏋️</div>
          <p className={styles.emptyText}>
            No workout days yet. Create one above to get started.
          </p>
        </div>
      ) : (
        <ul className={styles.list} role="list">
          {days.map((day) => (
            <li key={day.id}>
              <div className={styles.dayCard}>
                {editingId === day.id ? (
                  /* Edit mode */
                  <div className={styles.editForm}>
                    <input
                      ref={editInputRef}
                      type="text"
                      className={`${styles.editInput}${editError ? ` ${styles.inputError}` : ''}`}
                      value={editName}
                      onChange={(e) => {
                        setEditName(e.target.value);
                        if (editError) setEditError('');
                      }}
                      onKeyDown={handleEditKeyDown}
                      aria-label="Edit workout day name"
                    />
                    <button
                      className={styles.saveBtn}
                      onClick={saveEdit}
                      aria-label="Save"
                    >
                      ✓
                    </button>
                    <button
                      className={styles.cancelBtn}
                      onClick={cancelEdit}
                      aria-label="Cancel edit"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  /* Display mode */
                  <>
                    <Link
                      to={`/workout/${day.id}`}
                      className={styles.dayLink}
                    >
                      {day.name}
                    </Link>
                    <button
                      className={styles.editBtn}
                      onClick={() => startEdit(day)}
                      aria-label={`Edit ${day.name}`}
                    >
                      ✏️
                    </button>
                    <button
                      className={styles.deleteBtn}
                      onClick={() => setDeletingDay(day)}
                      aria-label={`Delete ${day.name}`}
                    >
                      🗑️
                    </button>
                  </>
                )}
              </div>
              {editingId === day.id && editError && (
                <p className={styles.editError} role="alert">{editError}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Delete confirmation dialog */}
      {deletingDay && (
        <div
          className={styles.confirmOverlay}
          onClick={() => setDeletingDay(null)}
          role="presentation"
        >
          <div
            className={styles.confirmDialog}
            role="alertdialog"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <p id="confirm-title" className={styles.confirmTitle}>
              Delete "{deletingDay.name}"?
            </p>
            <p id="confirm-desc" className={styles.confirmText}>
              This will remove the workout day. Your workout history will be kept.
            </p>
            <div className={styles.confirmActions}>
              <button
                className={styles.confirmCancel}
                onClick={() => setDeletingDay(null)}
              >
                Cancel
              </button>
              <button
                className={styles.confirmDelete}
                onClick={confirmDelete}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
