# Requirements Document

## Introduction

The Gym Tracker App is a mobile-friendly web application designed for tracking workouts at the gym. The system enables users to create custom workout day categories, receive exercise suggestions based on muscle groups, and get intelligent weight/rep recommendations based on their workout history. The application prioritizes offline functionality and uses local-first storage without requiring a hosted database.

## Glossary

- **Workout_Day**: A user-defined category for organizing exercises (e.g., Pull, Push, Leg)
- **Exercise**: A specific physical activity performed during a workout (e.g., leg curl, pull down)
- **Set**: A group of consecutive repetitions of an exercise
- **Rep**: A single repetition of an exercise movement
- **Weight_Level**: The resistance level or weight used for an exercise (abbreviated as "lvl" in logs)
- **Workout_Log**: A record of exercises performed on a specific date with associated sets, reps, and weight levels
- **Exercise_Suggestion**: A recommendation for exercises based on the selected workout day
- **Weight_Rep_Suggestion**: A recommendation for weight and reps based on previous workout history
- **Local_Storage**: Client-side data persistence mechanism (IndexedDB, LocalStorage, or similar)
- **Backup_File**: A JSON file containing exported workout data with a schema version identifier
- **Schema_Version**: A version identifier embedded in exported data to support forward compatibility during import

## Requirements

### Requirement 1: Workout Day Management

**User Story:** As a gym user, I want to create and manage custom workout day categories, so that I can organize my exercises by muscle groups or training splits.

#### Acceptance Criteria

1. THE System SHALL allow users to create new workout day categories with custom names
2. WHEN a user creates a workout day, THE System SHALL persist the workout day to Local_Storage immediately
3. IF a user attempts to create a workout day with a name that already exists, THEN THE System SHALL reject the creation and display a descriptive error message
4. THE System SHALL display all user-created workout days in alphabetical order for selection
5. THE System SHALL allow users to edit existing workout day names
6. IF a user attempts to rename a workout day to a name that already exists, THEN THE System SHALL reject the edit and display a descriptive error message
7. WHEN a user deletes a workout day, THE System SHALL remove the workout day and retain all associated Workout_Log entries

### Requirement 2: Exercise Suggestion

**User Story:** As a gym user, I want to receive exercise suggestions when I select a workout day, so that I can quickly choose appropriate exercises for my training session.

#### Acceptance Criteria

1. WHEN a user selects a workout day, THE System SHALL display a list of exercise suggestions ordered by frequency of past use on that workout day
2. THE System SHALL associate exercises with specific workout days based on user history
3. WHEN a user performs an exercise on a workout day, THE System SHALL remember this association for future suggestions
4. IF no exercise history exists for a workout day, THEN THE System SHALL display an empty suggestion list and prompt the user to add exercises
5. THE System SHALL allow users to search or filter exercises by name using case-insensitive substring matching
6. THE System SHALL allow users to add custom exercises not in the suggestion list

### Requirement 3: Weight and Rep Suggestions

**User Story:** As a gym user, I want to receive weight and rep suggestions based on my previous workouts, so that I can maintain progressive overload and track my strength gains.

#### Acceptance Criteria

1. WHEN a user selects an exercise, THE System SHALL display suggested weight levels and rep counts based on the most recent Workout_Log for that exercise
2. IF no previous Workout_Log exists for an exercise, THEN THE System SHALL display empty input fields without suggestions
3. THE System SHALL calculate suggestions using the last recorded Set data for the selected exercise
4. WHEN displaying suggestions, THE System SHALL show the date of the previous workout alongside the suggested values
5. WHEN the most recent Workout_Log contains multiple sets with different weight levels, THE System SHALL display the weight level and rep count from each set as individual suggestions

### Requirement 4: Workout Logging

**User Story:** As a gym user, I want to log my workout sets with weight levels and rep counts, so that I can track my progress over time.

#### Acceptance Criteria

1. WHEN a user completes a set, THE System SHALL record the exercise name, weight level, rep count, and set number
2. THE System SHALL allow users to log multiple sets for the same exercise
3. THE System SHALL allow users to add optional notes to individual sets
4. WHEN a workout log entry is created, THE System SHALL associate it with the current date
5. THE System SHALL persist all workout log entries to Local_Storage immediately
6. THE System SHALL allow users to edit recently logged sets before moving to the next exercise
7. THE System SHALL allow users to delete a logged set from the current workout session
8. WHEN a set is deleted, THE System SHALL NOT renumber the remaining sets (set numbers are immutable once assigned)
9. IF a user enters a weight level or rep count that is not a positive number, THEN THE System SHALL reject the input and display a validation error message

### Requirement 5: Data Persistence and Backup

**User Story:** As a gym user, I want my workout data to be saved securely with automatic backups, so that I don't lose my progress if my device is lost or damaged.

#### Acceptance Criteria

1. THE System SHALL use IndexedDB as the primary Local_Storage mechanism
2. IF IndexedDB is unavailable, THEN THE System SHALL fall back to LocalStorage
3. WHEN data is written to Local_Storage, THE System SHALL verify the write operation succeeded
4. THE System SHALL maintain data integrity across browser sessions
5. IF the storage quota is within 90% of capacity, THEN THE System SHALL notify the user that storage is nearly full
6. THE System SHALL automatically export workout data to a downloadable Backup_File on a configurable schedule (daily, weekly, or after each workout)
7. WHEN automatic backup is triggered, THE System SHALL prompt the user to save the Backup_File to their device storage
8. THE System SHALL display the date and time of the last successful backup in the application interface
9. IF no backup has been created in the last 7 days, THEN THE System SHALL display a warning notification to the user

### Requirement 6: Mobile Optimization

**User Story:** As a gym user, I want the application to work seamlessly on my mobile device, so that I can easily log workouts while at the gym.

#### Acceptance Criteria

1. THE System SHALL render a responsive interface optimized for mobile screen sizes
2. THE System SHALL use touch-friendly UI elements with minimum tap target sizes of 44x44 pixels
3. THE System SHALL prevent accidental zooming during input interactions
4. THE System SHALL maintain usability in both portrait and landscape orientations
5. THE System SHALL load and respond to user interactions within 2 seconds on standard mobile devices

### Requirement 7: Offline Functionality

**User Story:** As a gym user, I want the application to work without an internet connection, so that I can log workouts even when the gym has poor connectivity.

#### Acceptance Criteria

1. THE System SHALL function fully without requiring network connectivity
2. WHEN the application is loaded once, THE System SHALL cache all necessary assets for offline use via a Service Worker
3. THE System SHALL display all previously logged workout data when offline
4. THE System SHALL allow users to create new workout logs when offline
5. THE System SHALL persist all data locally without requiring server synchronization

### Requirement 8: Workout History

**User Story:** As a gym user, I want to view my previous workout logs, so that I can track my progress and identify trends in my training.

#### Acceptance Criteria

1. THE System SHALL display a chronological list of all workout logs sorted by date in descending order (most recent first)
2. WHEN viewing workout history, THE System SHALL show the date, exercises, sets, reps, and weight levels for each workout
3. THE System SHALL allow users to filter workout history by workout day category
4. THE System SHALL allow users to filter workout history by exercise name
5. THE System SHALL allow users to view detailed notes associated with specific sets
6. IF no workout logs exist, THEN THE System SHALL display an empty state message encouraging the user to start a workout

### Requirement 9: Data Export

**User Story:** As a gym user, I want to export my workout data, so that I can back up my progress or analyze it in other tools.

#### Acceptance Criteria

1. THE System SHALL provide an export function that generates a downloadable Backup_File containing all workout data
2. WHEN exporting data, THE System SHALL use JSON format with a Schema_Version identifier
3. THE System SHALL include all workout logs, workout days, and exercise associations in the export
4. THE System SHALL allow users to export data for a specific date range
5. THE System SHALL generate export files with timestamps in the filename for easy identification (format: gym-tracker-export-YYYY-MM-DD.json)
6. IF no workout data exists for the selected date range, THEN THE System SHALL inform the user and prevent generating an empty export file

### Requirement 10: Data Import

**User Story:** As a gym user, I want to import previously exported workout data, so that I can restore my history or migrate between devices.

#### Acceptance Criteria

1. THE System SHALL provide an import function that accepts previously exported Backup_File data
2. WHEN importing data, THE System SHALL validate the file format and Schema_Version before processing
3. IF the import file is invalid or has an unrecognized Schema_Version, THEN THE System SHALL display a descriptive error message and prevent data corruption
4. THE System SHALL merge imported data with existing data without creating duplicates
5. WHEN import is successful, THE System SHALL display a confirmation message with the number of records imported
6. FOR ALL valid Backup_File data, exporting then importing SHALL produce an equivalent dataset (round-trip property)

### Requirement 11: Cloud Storage Integration (Optional)

**User Story:** As a gym user, I want to optionally sync my workout data to my personal cloud storage, so that I have an additional backup layer without requiring a hosted database.

#### Acceptance Criteria

1. WHERE cloud storage integration is enabled, THE System SHALL support connecting to user-owned cloud storage providers (Google Drive, Dropbox, or iCloud)
2. WHEN cloud storage is connected, THE System SHALL automatically upload Backup_File data to the user's cloud storage folder
3. THE System SHALL encrypt Backup_File data before uploading to cloud storage using client-side encryption
4. WHEN the application loads, THE System SHALL check for newer Backup_File data in cloud storage and offer to restore from the newest file
5. THE System SHALL allow users to disconnect cloud storage integration at any time
6. THE System SHALL function fully without cloud storage integration (local-first approach)
