# Design Document: Gym Tracker App

## Overview

The Gym Tracker App is a local-first, mobile-optimized Progressive Web Application (PWA) built with React and TypeScript. It uses IndexedDB (via Dexie.js) as the primary storage layer with a LocalStorage fallback. The app runs entirely client-side with no backend server, leveraging a Service Worker for offline asset caching. The architecture follows a layered approach: UI components → application logic → data access layer → storage abstraction.

### Key Design Decisions

1. **React + TypeScript**: Provides type safety, component reusability, and a large ecosystem for PWA tooling.
2. **Dexie.js for IndexedDB**: Simplifies IndexedDB interactions with a promise-based API, schema versioning, and query capabilities.
3. **Vite + vite-plugin-pwa**: Fast build tooling with built-in PWA/Service Worker support via Workbox.
4. **No backend**: All data lives in the browser. Export/import provides portability. Optional cloud storage uses client-side API integrations.

## Architecture

```mermaid
graph TB
    subgraph "Browser"
        subgraph "UI Layer (React)"
            Pages["Pages<br/>(WorkoutDays, ActiveWorkout,<br/>History, Settings)"]
            Components["Shared Components<br/>(SetLogger, ExercisePicker,<br/>SuggestionCard)"]
        end

        subgraph "Application Layer"
            WorkoutService["WorkoutService"]
            SuggestionEngine["SuggestionEngine"]
            ExportImportService["ExportImportService"]
            BackupScheduler["BackupScheduler"]
        end

        subgraph "Data Access Layer"
            StorageAdapter["StorageAdapter<br/>(interface)"]
            DexieAdapter["DexieAdapter<br/>(IndexedDB)"]
            LocalStorageAdapter["LocalStorageAdapter<br/>(fallback)"]
        end

        subgraph "Infrastructure"
            ServiceWorker["Service Worker<br/>(Workbox)"]
            CloudConnector["CloudConnector<br/>(optional)"]
        end
    end

    Pages --> WorkoutService
    Pages --> SuggestionEngine
    Pages --> ExportImportService
    Components --> WorkoutService
    WorkoutService --> StorageAdapter
    SuggestionEngine --> StorageAdapter
    ExportImportService --> StorageAdapter
    BackupScheduler --> ExportImportService
    StorageAdapter --> DexieAdapter
    StorageAdapter --> LocalStorageAdapter
    ExportImportService --> CloudConnector
```

### Layer Responsibilities

- **UI Layer**: React components handling user interaction, form validation, and display. Uses React Context for shared state.
- **Application Layer**: Business logic services. Stateless functions that operate on data from the storage layer.
- **Data Access Layer**: Storage abstraction with a common interface. DexieAdapter is primary; LocalStorageAdapter is fallback.
- **Infrastructure**: Service Worker for offline caching; CloudConnector for optional cloud backup integration.

## Components and Interfaces

### StorageAdapter Interface

The storage abstraction provides a unified API regardless of the underlying storage mechanism.

```typescript
interface StorageAdapter {
  // Workout Days
  getWorkoutDays(): Promise<WorkoutDay[]>;
  addWorkoutDay(name: string): Promise<WorkoutDay>;
  updateWorkoutDay(id: string, name: string): Promise<void>;
  deleteWorkoutDay(id: string): Promise<void>;

  // Exercises
  getExercises(): Promise<Exercise[]>;
  addExercise(exercise: Omit<Exercise, 'id'>): Promise<Exercise>;

  // Workout Logs
  addWorkoutLog(log: Omit<WorkoutLog, 'id'>): Promise<WorkoutLog>;
  getWorkoutLogs(filter?: WorkoutLogFilter): Promise<WorkoutLog[]>;
  getLatestLogForExercise(exerciseId: string): Promise<WorkoutLog | null>;

  // Sets
  addSet(set: Omit<WorkoutSet, 'id'>): Promise<WorkoutSet>;
  updateSet(id: string, data: Partial<WorkoutSet>): Promise<void>;
  deleteSet(id: string): Promise<void>;
  getSetsForLog(logId: string): Promise<WorkoutSet[]>;

  // Bulk operations (for import/export)
  exportAll(): Promise<ExportData>;
  importAll(data: ExportData, mergeStrategy: 'merge' | 'replace'): Promise<ImportResult>;

  // Storage health
  getStorageUsage(): Promise<{ used: number; quota: number }>;
  verifyWrite(key: string): Promise<boolean>;
}
```

### WorkoutService

Orchestrates workout session logic: creating logs, adding sets, managing active workout state.

```typescript
interface WorkoutService {
  startWorkout(workoutDayId: string): Promise<WorkoutLog>;
  addSetToWorkout(logId: string, set: SetInput): Promise<WorkoutSet>;
  updateSet(setId: string, data: Partial<SetInput>): Promise<void>;
  deleteSet(setId: string): Promise<void>;
  getActiveWorkout(): WorkoutLog | null;
  completeWorkout(logId: string): Promise<void>;
}

interface SetInput {
  exerciseId: string;
  weightLevel: number;
  reps: number;
  setNumber: number;
  notes?: string;
}
```

### SuggestionEngine

Provides exercise and weight/rep suggestions based on workout history.

```typescript
interface SuggestionEngine {
  getExerciseSuggestions(workoutDayId: string): Promise<ExerciseSuggestion[]>;
  getWeightRepSuggestion(exerciseId: string): Promise<WeightRepSuggestion | null>;
  searchExercises(query: string): Promise<Exercise[]>;
}

interface ExerciseSuggestion {
  exercise: Exercise;
  frequency: number; // times used on this workout day
}

interface WeightRepSuggestion {
  sets: Array<{ setNumber: number; weightLevel: number; reps: number }>;
  previousDate: Date;
}
```

### ExportImportService

Handles data serialization, export file generation, import validation, and merge logic.

```typescript
interface ExportImportService {
  exportAll(): Promise<Blob>;
  exportDateRange(startDate: Date, endDate: Date): Promise<Blob>;
  importFromFile(file: File): Promise<ImportResult>;
  validateImportFile(file: File): Promise<ValidationResult>;
  generateFilename(): string;
}

interface ImportResult {
  success: boolean;
  recordsImported: number;
  duplicatesSkipped: number;
  errors: string[];
}

interface ValidationResult {
  valid: boolean;
  schemaVersion: string | null;
  errors: string[];
}
```

### HistoryService

Provides filtered and sorted access to workout history.

```typescript
interface HistoryService {
  getHistory(filter?: WorkoutLogFilter): Promise<WorkoutLogWithSets[]>;
  filterByWorkoutDay(workoutDayId: string): Promise<WorkoutLogWithSets[]>;
  filterByExercise(exerciseId: string): Promise<WorkoutLogWithSets[]>;
}

interface WorkoutLogWithSets extends WorkoutLog {
  sets: WorkoutSet[];
  workoutDayName: string;
}
```

The `getHistory` method returns logs sorted by date descending (most recent first). Each log is enriched with its associated sets and the workout day name for display. `filterByExercise` returns logs that contain at least one set for the given exercise.

### BackupScheduler

Manages automatic backup scheduling and backup status tracking.

```typescript
interface BackupScheduler {
  getSchedule(): BackupSchedule;
  setSchedule(schedule: BackupSchedule): Promise<void>;
  getLastBackupTime(): Date | null;
  isBackupOverdue(): boolean;
  triggerBackup(): Promise<Blob>;
}

type BackupSchedule = 'daily' | 'weekly' | 'after-workout' | 'disabled';
```

### CloudConnector (Optional)

Abstracts cloud storage provider interactions.

```typescript
interface CloudConnector {
  connect(provider: CloudProvider): Promise<void>;
  disconnect(): Promise<void>;
  uploadBackup(data: Blob): Promise<void>;
  getLatestBackup(): Promise<{ data: Blob; timestamp: Date } | null>;
  isConnected(): boolean;
}

type CloudProvider = 'google-drive' | 'dropbox' | 'icloud';
```

## Data Models

### Core Entities

```typescript
interface WorkoutDay {
  id: string;          // UUID
  name: string;        // User-defined name, unique
  createdAt: Date;
  updatedAt: Date;
}

interface Exercise {
  id: string;          // UUID
  name: string;        // Exercise name
  isCustom: boolean;   // Whether user-created
  createdAt: Date;
}

interface ExerciseDayAssociation {
  id: string;          // UUID
  exerciseId: string;  // FK to Exercise
  workoutDayId: string; // FK to WorkoutDay
  frequency: number;   // Times this exercise was done on this day
  lastUsedAt: Date;
}

interface WorkoutLog {
  id: string;          // UUID
  workoutDayId: string; // FK to WorkoutDay
  date: Date;          // Workout date
  createdAt: Date;
  completedAt?: Date;
}

interface WorkoutSet {
  id: string;          // UUID
  workoutLogId: string; // FK to WorkoutLog
  exerciseId: string;  // FK to Exercise
  setNumber: number;   // 1-based set index
  weightLevel: number; // Must be > 0
  reps: number;        // Must be > 0
  notes?: string;      // Optional notes
  createdAt: Date;
  updatedAt: Date;
}
```

### Export/Import Schema

```typescript
interface ExportData {
  schemaVersion: string;  // e.g., "1.0.0"
  exportedAt: string;     // ISO 8601 timestamp
  data: {
    workoutDays: WorkoutDay[];
    exercises: Exercise[];
    exerciseDayAssociations: ExerciseDayAssociation[];
    workoutLogs: WorkoutLog[];
    workoutSets: WorkoutSet[];
  };
}
```

### IndexedDB Schema (Dexie)

```typescript
// Dexie database definition
const db = new Dexie('GymTrackerDB');
db.version(1).stores({
  workoutDays: 'id, name, createdAt',
  exercises: 'id, name, isCustom',
  exerciseDayAssociations: 'id, exerciseId, workoutDayId, &[exerciseId+workoutDayId]', // & = unique compound index
  workoutLogs: 'id, workoutDayId, date, createdAt',
  workoutSets: 'id, workoutLogId, exerciseId, setNumber, createdAt'
});
```

### Storage Fallback Strategy

```mermaid
flowchart TD
    A[App Starts] --> B{IndexedDB Available?}
    B -->|Yes| C[Use DexieAdapter]
    B -->|No| D[Use LocalStorageAdapter]
    C --> E[Verify Write]
    D --> E
    E -->|Success| F[Continue]
    E -->|Failure| G[Notify User of Storage Error]
```

The LocalStorageAdapter serializes all data as JSON under namespaced keys (e.g., `gym-tracker:workoutDays`). It provides the same interface but with limitations on query performance and storage capacity (~5MB vs ~50MB+ for IndexedDB).

### Suggestion Algorithm

**Exercise Suggestions** (Requirement 2):
1. Query `ExerciseDayAssociation` for the selected `workoutDayId`
2. Sort by `frequency` descending (most-used exercises first)
3. Return the associated `Exercise` objects with frequency counts

**Weight/Rep Suggestions** (Requirement 3):
1. Call `StorageAdapter.getLatestLogForExercise(exerciseId)` to find the most recent `WorkoutLog` containing sets for this exercise
2. Call `StorageAdapter.getSetsForLog(logId)` to retrieve all sets from that log
3. Filter to only sets matching the target `exerciseId`
4. Return each set's `weightLevel` and `reps` as suggestions, along with the log date

### Duplicate Detection (Import)

When merging imported data, duplicates are detected by matching on the `id` field. If an entity with the same `id` already exists in the local database, it is skipped. This preserves the user's local edits while adding only new records from the import.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Storage round-trip

*For any* entity (WorkoutDay, Exercise, WorkoutLog, WorkoutSet), writing it to storage and then reading it back SHALL produce an equivalent object.

**Validates: Requirements 1.2, 4.5, 5.3, 5.4**

### Property 2: Duplicate workout day rejection

*For any* workout day name that already exists in storage, attempting to create another workout day with the same name SHALL result in a rejection error, and the total count of workout days SHALL remain unchanged. This property also applies to renaming: renaming a workout day to an existing name SHALL be rejected.

**Validates: Requirements 1.3, 1.6**

### Property 3: Workout day alphabetical ordering

*For any* set of workout days in storage, retrieving all workout days SHALL return them sorted alphabetically by name.

**Validates: Requirements 1.4**

### Property 4: Workout day deletion retains logs

*For any* workout day with associated workout logs, deleting the workout day SHALL remove it from the workout day list while all associated WorkoutLog and WorkoutSet entries SHALL remain in storage with their original workoutDayId intact.

**Validates: Requirements 1.7**

### Property 5: Exercise suggestions ordered by frequency

*For any* workout day with exercise history, the exercise suggestions SHALL be returned in descending order of usage frequency on that workout day.

**Validates: Requirements 2.1**

### Property 6: Exercise-day association from usage

*For any* exercise logged on a workout day, that exercise SHALL appear in the suggestion list when the same workout day is subsequently queried for suggestions.

**Validates: Requirements 2.3**

### Property 7: Exercise search case-insensitive substring

*For any* exercise in the system and any substring of that exercise's name (in any letter case), searching with that substring SHALL return results that include that exercise.

**Validates: Requirements 2.5**

### Property 8: Weight/rep suggestion from most recent log

*For any* exercise with multiple workout logs on different dates, the weight/rep suggestion SHALL return the set data from the most recent log and SHALL include the date of that log.

**Validates: Requirements 3.1, 3.4**

### Property 9: Multi-set suggestions

*For any* exercise whose most recent workout log contains N sets with varying weight levels, the suggestion SHALL return exactly N set suggestions matching each set's weight level and rep count.

**Validates: Requirements 3.5**

### Property 10: Set recording completeness

*For any* N valid sets logged for an exercise in a workout, all N sets SHALL be retrievable with correct exercise name, weight level, rep count, set number, and notes (when provided).

**Validates: Requirements 4.1, 4.2, 4.3**

### Property 11: Workout log date association

*For any* workout log created, the log's date field SHALL match the date on which it was created.

**Validates: Requirements 4.4**

### Property 12: Set editing preserves identity

*For any* logged set, editing its weight level or rep count SHALL update only the modified fields while preserving the set's identity (id, workoutLogId, exerciseId, setNumber).

**Validates: Requirements 4.6**

### Property 13: Set deletion reduces count

*For any* workout log with N sets, deleting one set SHALL result in exactly N-1 sets remaining for that log, and the deleted set SHALL no longer be retrievable.

**Validates: Requirements 4.7**

### Property 14: Input validation rejects non-positive numbers

*For any* weight level or rep count value that is zero, negative, NaN, or non-numeric, the validation function SHALL reject the input and return an error.

**Validates: Requirements 4.9**

### Property 15: History sorted descending by date

*For any* collection of workout logs, retrieving the history SHALL return them sorted by date in descending order (most recent first).

**Validates: Requirements 8.1**

### Property 16: History filtering correctness

*For any* workout day filter or exercise name filter applied to workout history, all returned logs SHALL match the specified filter criteria, and no matching logs SHALL be excluded.

**Validates: Requirements 8.3, 8.4**

### Property 17: Export completeness

*For any* dataset in storage, exporting all data SHALL produce an ExportData object containing every WorkoutDay, Exercise, ExerciseDayAssociation, WorkoutLog, and WorkoutSet present in storage.

**Validates: Requirements 9.1**

### Property 18: Export format and filename

*For any* export operation, the output SHALL be valid JSON containing a schemaVersion field, and the generated filename SHALL match the pattern `gym-tracker-export-YYYY-MM-DD.json`.

**Validates: Requirements 9.2, 9.5**

### Property 19: Date range export filtering

*For any* date range applied to an export, the exported workout logs SHALL only include logs whose date falls within the specified range (inclusive), and all logs within the range SHALL be included.

**Validates: Requirements 9.4**

### Property 20: Import validation rejects invalid files

*For any* file that is not valid JSON, lacks a schemaVersion field, or has an unrecognized schemaVersion, the import function SHALL reject the file with a descriptive error, and existing data in storage SHALL remain unchanged.

**Validates: Requirements 10.2, 10.3**

### Property 21: Import merge idempotence

*For any* valid export file, importing it twice SHALL result in the same dataset as importing it once (no duplicate records created on the second import).

**Validates: Requirements 10.4**

### Property 22: Import record count accuracy

*For any* successful import, the reported number of records imported SHALL equal the actual number of new records added to storage.

**Validates: Requirements 10.5**

### Property 23: Export/import round-trip

*For any* valid dataset, exporting all data and then importing the resulting file into an empty storage SHALL produce a dataset equivalent to the original.

**Validates: Requirements 10.6**

### Property 24: Cloud backup encryption round-trip

*For any* Backup_File data, encrypting and then decrypting SHALL produce data equivalent to the original.

**Validates: Requirements 11.3**

## Error Handling

### Storage Errors

| Error Scenario | Handling Strategy |
|---|---|
| IndexedDB unavailable | Detect via feature check at startup; fall back to LocalStorageAdapter; log warning |
| Write verification failure | Retry once; if still fails, display error toast to user with retry option |
| Storage quota exceeded (≥90%) | Display persistent warning banner; prevent new writes if 100% full |
| Corrupted IndexedDB | Attempt to read; if fails, offer user option to clear and restore from backup |

### Import/Export Errors

| Error Scenario | Handling Strategy |
|---|---|
| Invalid JSON in import file | Return ValidationResult with `valid: false` and descriptive error; no data modified |
| Unrecognized schema version | Return ValidationResult with version mismatch error; no data modified |
| Empty date range export | Return error message; do not generate file |
| File read failure | Catch FileReader errors; display user-friendly error message |

### Validation Errors

| Error Scenario | Handling Strategy |
|---|---|
| Duplicate workout day name | Reject creation; return error with existing name |
| Non-positive weight/rep values | Reject input at form level; display inline validation error |
| Empty workout day name | Reject creation; display "name required" error |
| Empty exercise name | Reject creation; display "name required" error |

### Cloud Storage Errors (Optional Feature)

| Error Scenario | Handling Strategy |
|---|---|
| Cloud auth failure | Display connection error; allow retry; app continues in local-only mode |
| Upload failure | Queue for retry; display warning; app continues normally |
| Download/restore failure | Display error; offer manual import as alternative |
| Encryption failure | Log error; do not upload unencrypted data; notify user |

## Testing Strategy

### Testing Framework

- **Unit & Integration Tests**: Vitest (fast, Vite-native, TypeScript support)
- **Property-Based Tests**: fast-check (mature PBT library for TypeScript/JavaScript)
- **Component Tests**: React Testing Library (for UI component behavior)

### Dual Testing Approach

**Unit Tests** focus on:
- Specific examples and edge cases (e.g., empty workout day name, zero reps)
- Integration points between services (e.g., WorkoutService → StorageAdapter)
- Error condition handling (e.g., invalid import files, storage failures)

**Property-Based Tests** focus on:
- Universal properties that hold for all valid inputs (Properties 1–24)
- Comprehensive input coverage through randomized generation
- Each property test runs a minimum of 100 iterations
- Each property test is tagged with: **Feature: gym-tracker, Property {number}: {title}**

### Project Structure

```
src/
  models/
    types.ts                          # All domain interfaces (WorkoutDay, Exercise, WorkoutSet, etc.)
    validation.ts                     # Input validation (positive numbers, non-empty names)
    export-schema.ts                  # ExportData interface and schema version constants

  storage/
    storage-adapter.ts                # StorageAdapter interface
    dexie-adapter.ts                  # IndexedDB implementation via Dexie
    local-storage-adapter.ts          # LocalStorage fallback implementation
    storage-factory.ts                # Detects availability, returns correct adapter

  workout/
    workout-service.ts                # Start/complete workouts, add/edit/delete sets
    suggestion-engine.ts              # Exercise suggestions (frequency) and weight/rep suggestions

  history/
    history-service.ts                # Query logs, filter by day/exercise, sort by date

  data-transfer/
    export-service.ts                 # Export all, export by date range, filename generation
    import-service.ts                 # Validate, parse, merge-import logic
    backup-scheduler.ts               # Schedule config, overdue check, trigger backup

  cloud/
    cloud-connector.ts                # Optional cloud provider abstraction
    encryption.ts                     # Client-side encrypt/decrypt for cloud backups

  ui/
    pages/
      WorkoutDaysPage.tsx             # Manage workout day categories
      ActiveWorkoutPage.tsx           # Log sets during a workout session
      HistoryPage.tsx                 # View and filter workout history
      SettingsPage.tsx                # Backup schedule, export/import, cloud config
    components/
      SetLogger.tsx                   # Input form for weight, reps, notes
      ExercisePicker.tsx              # Search/select/add exercises
      SuggestionCard.tsx              # Display weight/rep suggestions
    App.tsx                           # Root component with routing
    main.tsx                          # Entry point

  service-worker.ts                   # Workbox SW registration for offline caching
```

### Test Organization

Tests are co-located by domain behavior, each folder containing both unit and property tests:

```
src/
  __tests__/
    helpers/
      arbitraries.ts                  # Shared fast-check generators for all domain objects
      test-storage.ts                 # In-memory StorageAdapter for test isolation

    storage/
      storage-roundtrip.test.ts       # Unit: specific read/write examples
      storage-roundtrip.property.ts   # P1: storage round-trip
      workout-day-crud.test.ts        # Unit: create, edit, delete workout days
      workout-day-crud.property.ts    # P2: duplicate rejection, P3: alphabetical order, P4: deletion retains logs

    workout/
      set-logging.test.ts             # Unit: log sets, edge cases
      set-logging.property.ts         # P10: recording completeness, P11: date association, P12: edit preserves identity, P13: deletion reduces count
      validation.test.ts              # Unit: specific invalid inputs
      validation.property.ts          # P14: rejects non-positive numbers

    suggestions/
      exercise-suggestions.test.ts    # Unit: empty day, single exercise
      exercise-suggestions.property.ts # P5: frequency ordering, P6: association from usage
      exercise-search.test.ts         # Unit: exact match, no results
      exercise-search.property.ts     # P7: case-insensitive substring
      weight-rep-suggestions.test.ts  # Unit: no history, single set
      weight-rep-suggestions.property.ts # P8: most recent log, P9: multi-set suggestions

    history/
      history-query.test.ts           # Unit: empty history, single log
      history-query.property.ts       # P15: descending date sort, P16: filtering correctness

    data-transfer/
      export.test.ts                  # Unit: empty export, date range edge cases
      export.property.ts              # P17: completeness, P18: format/filename, P19: date range filtering
      import.test.ts                  # Unit: corrupt file, version mismatch
      import.property.ts              # P20: rejects invalid, P21: merge idempotence, P22: count accuracy
      roundtrip.property.ts           # P23: export/import round-trip

    cloud/
      encryption.test.ts              # Unit: specific encrypt/decrypt examples
      encryption.property.ts          # P24: encryption round-trip
```

### Property Test Configuration

Each property-based test must:
1. Use `fast-check` with `fc.assert` and `fc.property`
2. Run minimum 100 iterations (`{ numRuns: 100 }`)
3. Include a comment referencing the design property number
4. Use custom arbitraries for domain objects (WorkoutDay, Exercise, WorkoutSet, etc.)

### Custom Arbitraries

Define reusable generators for domain objects:
- `arbWorkoutDay()`: Generates valid WorkoutDay objects with unique names
- `arbExercise()`: Generates valid Exercise objects
- `arbWorkoutSet()`: Generates valid WorkoutSet objects with positive weight/reps
- `arbExportData()`: Generates valid ExportData objects with consistent references
- `arbInvalidExportData()`: Generates malformed export data for validation testing
