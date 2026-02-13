import { describe, it, expect } from 'vitest';
import {
  validateSetInput,
  validateWorkoutDayName,
  validateExerciseName,
} from '../../models/validation';

describe('validateSetInput', () => {
  it('accepts valid positive weight and integer reps', () => {
    const result = validateSetInput(50, 10);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts decimal weight values', () => {
    const result = validateSetInput(2.5, 8);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects zero weight', () => {
    const result = validateSetInput(0, 10);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.some(e => e.toLowerCase().includes('weight'))).toBe(true);
  });

  it('rejects negative weight', () => {
    const result = validateSetInput(-5, 10);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('weight'))).toBe(true);
  });

  it('rejects zero reps', () => {
    const result = validateSetInput(50, 0);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('reps'))).toBe(true);
  });

  it('rejects negative reps', () => {
    const result = validateSetInput(50, -3);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('reps'))).toBe(true);
  });

  it('rejects NaN weight', () => {
    const result = validateSetInput(NaN, 10);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('weight'))).toBe(true);
  });

  it('rejects NaN reps', () => {
    const result = validateSetInput(50, NaN);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('reps'))).toBe(true);
  });

  it('rejects Infinity weight', () => {
    const result = validateSetInput(Infinity, 10);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('weight'))).toBe(true);
  });

  it('rejects -Infinity reps', () => {
    const result = validateSetInput(50, -Infinity);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('reps'))).toBe(true);
  });

  it('rejects non-integer reps', () => {
    const result = validateSetInput(50, 3.5);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('reps'))).toBe(true);
  });

  it('collects errors for both invalid weight and reps', () => {
    const result = validateSetInput(-1, -1);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBe(2);
  });
});

describe('validateWorkoutDayName', () => {
  it('accepts a valid name', () => {
    const result = validateWorkoutDayName('Push Day');
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects an empty string', () => {
    const result = validateWorkoutDayName('');
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('empty'))).toBe(true);
  });

  it('rejects a whitespace-only string', () => {
    const result = validateWorkoutDayName('   ');
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('empty'))).toBe(true);
  });

  it('accepts a name with leading/trailing whitespace (non-empty after trim)', () => {
    const result = validateWorkoutDayName('  Leg Day  ');
    expect(result.valid).toBe(true);
  });
});

describe('validateExerciseName', () => {
  it('accepts a valid name', () => {
    const result = validateExerciseName('Bench Press');
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects an empty string', () => {
    const result = validateExerciseName('');
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('empty'))).toBe(true);
  });

  it('rejects a whitespace-only string', () => {
    const result = validateExerciseName('  \t\n  ');
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.toLowerCase().includes('empty'))).toBe(true);
  });

  it('accepts a name with leading/trailing whitespace (non-empty after trim)', () => {
    const result = validateExerciseName('  Deadlift  ');
    expect(result.valid).toBe(true);
  });
});
