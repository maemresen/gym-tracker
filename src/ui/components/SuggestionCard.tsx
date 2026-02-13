import { useState, useEffect, useRef } from 'react';
import type { StorageAdapter } from '../../storage/storage-adapter';
import { SuggestionEngine } from '../../workout/suggestion-engine';
import type { WeightRepSuggestion } from '../../workout/suggestion-engine';
import styles from './SuggestionCard.module.css';

export interface SuggestionCardProps {
  exerciseId: string;
  storage: StorageAdapter;
}

export default function SuggestionCard({ exerciseId, storage }: SuggestionCardProps) {
  const [suggestion, setSuggestion] = useState<WeightRepSuggestion | null | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  const engineRef = useRef<SuggestionEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new SuggestionEngine(storage);
  }
  const engine = engineRef.current;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    engine.getWeightRepSuggestion(exerciseId).then((result) => {
      if (!cancelled) {
        setSuggestion(result);
        setLoading(false);
      }
    });

    return () => { cancelled = true; };
  }, [engine, exerciseId]);

  if (loading) {
    return (
      <div className={styles.card} aria-busy="true" aria-label="Loading suggestions">
        <p className={styles.loadingText}>Loading suggestions…</p>
      </div>
    );
  }

  // Empty state — no previous workout history
  if (!suggestion) {
    return (
      <div className={styles.card} aria-label="No previous workout data">
        <div className={styles.emptyState}>
          <span className={styles.emptyIcon} aria-hidden="true">📝</span>
          <p className={styles.emptyText}>No previous data for this exercise. Your sets will appear as suggestions next time.</p>
        </div>
      </div>
    );
  }

  const formattedDate = suggestion.previousDate.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className={styles.card} aria-label="Weight and rep suggestions">
      <div className={styles.header}>
        <h3 className={styles.title}>Previous Workout</h3>
        <time className={styles.date} dateTime={suggestion.previousDate.toISOString()}>
          {formattedDate}
        </time>
      </div>

      <div className={styles.setList} role="list" aria-label="Set suggestions">
        {suggestion.sets.map((set) => (
          <div key={set.setNumber} className={styles.setRow} role="listitem">
            <span className={styles.setNumber}>Set {set.setNumber}</span>
            <span className={styles.setDetail}>
              <span className={styles.value}>{set.weightLevel}</span>
              <span className={styles.label}> lvl</span>
            </span>
            <span className={styles.separator} aria-hidden="true">×</span>
            <span className={styles.setDetail}>
              <span className={styles.value}>{set.reps}</span>
              <span className={styles.label}> reps</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
