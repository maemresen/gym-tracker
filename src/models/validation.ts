export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateSetInput(weight: number, reps: number): ValidationResult {
  const errors: string[] = [];

  if (typeof weight !== 'number' || isNaN(weight)) {
    errors.push('Weight must be a number');
  } else if (!isFinite(weight)) {
    errors.push('Weight must be a finite number');
  } else if (weight <= 0) {
    errors.push('Weight must be greater than zero');
  }

  if (typeof reps !== 'number' || isNaN(reps)) {
    errors.push('Reps must be a number');
  } else if (!isFinite(reps)) {
    errors.push('Reps must be a finite number');
  } else if (reps <= 0) {
    errors.push('Reps must be greater than zero');
  } else if (!Number.isInteger(reps)) {
    errors.push('Reps must be a whole number');
  }

  return { valid: errors.length === 0, errors };
}

export function validateWorkoutDayName(name: string): ValidationResult {
  const errors: string[] = [];

  if (typeof name !== 'string') {
    errors.push('Workout day name must be a string');
  } else if (name.trim().length === 0) {
    errors.push('Workout day name cannot be empty');
  }

  return { valid: errors.length === 0, errors };
}

export function validateExerciseName(name: string): ValidationResult {
  const errors: string[] = [];

  if (typeof name !== 'string') {
    errors.push('Exercise name must be a string');
  } else if (name.trim().length === 0) {
    errors.push('Exercise name cannot be empty');
  }

  return { valid: errors.length === 0, errors };
}
