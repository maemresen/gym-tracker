import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SuggestionCard from '../../ui/components/SuggestionCard';
import { InMemoryStorageAdapter } from '../helpers/test-storage';

describe('SuggestionCard', () => {
  let storage: InMemoryStorageAdapter;

  beforeEach(() => {
    storage = new InMemoryStorageAdapter();
  });

  it('shows empty state when no history exists', async () => {
    render(<SuggestionCard exerciseId="nonexistent-id" storage={storage} />);

    const emptyMsg = await screen.findByText(/no previous data/i);
    expect(emptyMsg).toBeInTheDocument();
  });

  it('displays previous workout date and set suggestions', async () => {
    const day = await storage.addWorkoutDay('Push');
    const ex = await storage.addExercise({ name: 'Bench Press', isCustom: false, createdAt: new Date() });

    const logDate = new Date('2024-06-15');
    const log = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: logDate,
      createdAt: logDate,
    });

    await storage.addSet({
      workoutLogId: log.id,
      exerciseId: ex.id,
      setNumber: 1,
      weightLevel: 80,
      reps: 8,
      createdAt: logDate,
      updatedAt: logDate,
    });
    await storage.addSet({
      workoutLogId: log.id,
      exerciseId: ex.id,
      setNumber: 2,
      weightLevel: 85,
      reps: 6,
      createdAt: logDate,
      updatedAt: logDate,
    });

    render(<SuggestionCard exerciseId={ex.id} storage={storage} />);

    // Wait for the date to appear (formatted as "Jun 15, 2024" or locale equivalent)
    const dateEl = await screen.findByText(/jun/i);
    expect(dateEl).toBeInTheDocument();

    // Check set suggestions are displayed individually
    expect(screen.getByText('Set 1')).toBeInTheDocument();
    expect(screen.getByText('Set 2')).toBeInTheDocument();

    // Check weight levels
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByText('85')).toBeInTheDocument();

    // Check reps
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
  });

  it('shows the "Previous Workout" heading', async () => {
    const day = await storage.addWorkoutDay('Legs');
    const ex = await storage.addExercise({ name: 'Squat', isCustom: false, createdAt: new Date() });

    const logDate = new Date('2024-03-10');
    const log = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: logDate,
      createdAt: logDate,
    });

    await storage.addSet({
      workoutLogId: log.id,
      exerciseId: ex.id,
      setNumber: 1,
      weightLevel: 100,
      reps: 5,
      createdAt: logDate,
      updatedAt: logDate,
    });

    render(<SuggestionCard exerciseId={ex.id} storage={storage} />);

    const heading = await screen.findByText('Previous Workout');
    expect(heading).toBeInTheDocument();
  });

  it('shows a single set suggestion correctly', async () => {
    const day = await storage.addWorkoutDay('Pull');
    const ex = await storage.addExercise({ name: 'Pull Up', isCustom: false, createdAt: new Date() });

    const logDate = new Date('2024-09-01');
    const log = await storage.addWorkoutLog({
      workoutDayId: day.id,
      date: logDate,
      createdAt: logDate,
    });

    await storage.addSet({
      workoutLogId: log.id,
      exerciseId: ex.id,
      setNumber: 1,
      weightLevel: 0,
      reps: 12,
      createdAt: logDate,
      updatedAt: logDate,
    });

    render(<SuggestionCard exerciseId={ex.id} storage={storage} />);

    await screen.findByText('Set 1');
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('has accessible aria labels', async () => {
    render(<SuggestionCard exerciseId="nonexistent-id" storage={storage} />);

    const card = await screen.findByLabelText('No previous workout data');
    expect(card).toBeInTheDocument();
  });
});
