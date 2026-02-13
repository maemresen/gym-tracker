import { ExportService } from './export-service';

export type BackupSchedule = 'daily' | 'weekly' | 'after-workout' | 'disabled';

const STORAGE_KEY_SCHEDULE = 'gym-tracker:backup-schedule';
const STORAGE_KEY_LAST_BACKUP = 'gym-tracker:last-backup-time';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export class BackupScheduler {
  constructor(private exportService: ExportService) {}

  getSchedule(): BackupSchedule {
    const stored = localStorage.getItem(STORAGE_KEY_SCHEDULE);
    if (
      stored === 'daily' ||
      stored === 'weekly' ||
      stored === 'after-workout' ||
      stored === 'disabled'
    ) {
      return stored;
    }
    return 'disabled';
  }

  async setSchedule(schedule: BackupSchedule): Promise<void> {
    localStorage.setItem(STORAGE_KEY_SCHEDULE, schedule);
  }

  getLastBackupTime(): Date | null {
    const stored = localStorage.getItem(STORAGE_KEY_LAST_BACKUP);
    if (!stored) {
      return null;
    }
    const date = new Date(stored);
    if (isNaN(date.getTime())) {
      return null;
    }
    return date;
  }

  isBackupOverdue(): boolean {
    const lastBackup = this.getLastBackupTime();
    if (lastBackup === null) {
      return true;
    }
    return Date.now() - lastBackup.getTime() > SEVEN_DAYS_MS;
  }

  async triggerBackup(): Promise<Blob> {
    const blob = await this.exportService.exportAll();
    localStorage.setItem(STORAGE_KEY_LAST_BACKUP, new Date().toISOString());
    return blob;
  }
}
