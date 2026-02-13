import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { BackupScheduler } from '../../data-transfer/backup-scheduler';
import { ExportService } from '../../data-transfer/export-service';
import { InMemoryStorageAdapter } from '../helpers/test-storage';

describe('BackupScheduler', () => {
  let storage: InMemoryStorageAdapter;
  let exportService: ExportService;
  let scheduler: BackupScheduler;

  beforeEach(() => {
    localStorage.clear();
    storage = new InMemoryStorageAdapter();
    exportService = new ExportService(storage);
    scheduler = new BackupScheduler(exportService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getSchedule', () => {
    it('returns "disabled" by default when nothing is stored', () => {
      expect(scheduler.getSchedule()).toBe('disabled');
    });

    it('returns the stored schedule preference', () => {
      localStorage.setItem('gym-tracker:backup-schedule', 'daily');
      expect(scheduler.getSchedule()).toBe('daily');
    });

    it('returns "disabled" for an invalid stored value', () => {
      localStorage.setItem('gym-tracker:backup-schedule', 'invalid-value');
      expect(scheduler.getSchedule()).toBe('disabled');
    });

    it.each(['daily', 'weekly', 'after-workout', 'disabled'] as const)(
      'returns "%s" when stored',
      (schedule) => {
        localStorage.setItem('gym-tracker:backup-schedule', schedule);
        expect(scheduler.getSchedule()).toBe(schedule);
      }
    );
  });

  describe('setSchedule', () => {
    it('persists the schedule to localStorage', async () => {
      await scheduler.setSchedule('weekly');
      expect(localStorage.getItem('gym-tracker:backup-schedule')).toBe('weekly');
    });

    it('overwrites a previous schedule', async () => {
      await scheduler.setSchedule('daily');
      await scheduler.setSchedule('after-workout');
      expect(scheduler.getSchedule()).toBe('after-workout');
    });
  });

  describe('getLastBackupTime', () => {
    it('returns null when no backup has been made', () => {
      expect(scheduler.getLastBackupTime()).toBeNull();
    });

    it('returns the stored date when a backup timestamp exists', () => {
      const timestamp = '2024-06-15T10:30:00.000Z';
      localStorage.setItem('gym-tracker:last-backup-time', timestamp);
      const result = scheduler.getLastBackupTime();
      expect(result).toBeInstanceOf(Date);
      expect(result!.toISOString()).toBe(timestamp);
    });

    it('returns null for an invalid date string', () => {
      localStorage.setItem('gym-tracker:last-backup-time', 'not-a-date');
      expect(scheduler.getLastBackupTime()).toBeNull();
    });
  });

  describe('isBackupOverdue', () => {
    it('returns true when no backup has ever been made', () => {
      expect(scheduler.isBackupOverdue()).toBe(true);
    });

    it('returns true when last backup was more than 7 days ago', () => {
      const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      localStorage.setItem(
        'gym-tracker:last-backup-time',
        eightDaysAgo.toISOString()
      );
      expect(scheduler.isBackupOverdue()).toBe(true);
    });

    it('returns false when last backup was less than 7 days ago', () => {
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      localStorage.setItem(
        'gym-tracker:last-backup-time',
        threeDaysAgo.toISOString()
      );
      expect(scheduler.isBackupOverdue()).toBe(false);
    });

    it('returns false when last backup was exactly now', () => {
      localStorage.setItem(
        'gym-tracker:last-backup-time',
        new Date().toISOString()
      );
      expect(scheduler.isBackupOverdue()).toBe(false);
    });

    it('returns true when stored timestamp is invalid', () => {
      localStorage.setItem('gym-tracker:last-backup-time', 'garbage');
      expect(scheduler.isBackupOverdue()).toBe(true);
    });
  });

  describe('triggerBackup', () => {
    it('delegates to ExportService.exportAll and returns the blob', async () => {
      await storage.addWorkoutDay('Push');

      const blob = await scheduler.triggerBackup();
      expect(blob).toBeInstanceOf(Blob);
      expect(blob.type).toBe('application/json');
    });

    it('updates the last backup timestamp after a successful backup', async () => {
      expect(scheduler.getLastBackupTime()).toBeNull();

      const before = Date.now();
      await scheduler.triggerBackup();
      const after = Date.now();

      const lastBackup = scheduler.getLastBackupTime();
      expect(lastBackup).not.toBeNull();
      expect(lastBackup!.getTime()).toBeGreaterThanOrEqual(before);
      expect(lastBackup!.getTime()).toBeLessThanOrEqual(after);
    });

    it('marks backup as not overdue after triggering', async () => {
      expect(scheduler.isBackupOverdue()).toBe(true);
      await scheduler.triggerBackup();
      expect(scheduler.isBackupOverdue()).toBe(false);
    });

    it('does not update timestamp if export fails', async () => {
      vi.spyOn(exportService, 'exportAll').mockRejectedValueOnce(
        new Error('Storage error')
      );

      await expect(scheduler.triggerBackup()).rejects.toThrow('Storage error');
      expect(scheduler.getLastBackupTime()).toBeNull();
    });
  });
});
