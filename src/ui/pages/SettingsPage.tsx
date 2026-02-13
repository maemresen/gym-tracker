import { useState, useEffect, useCallback, useRef } from 'react';
import type { StorageAdapter } from '../../storage/storage-adapter';
import { createStorageAdapter } from '../../storage/storage-factory';
import { ExportService } from '../../data-transfer/export-service';
import { ImportService } from '../../data-transfer/import-service';
import { BackupScheduler } from '../../data-transfer/backup-scheduler';
import type { BackupSchedule } from '../../data-transfer/backup-scheduler';
import type { ImportResult } from '../../models/export-schema';
import styles from './SettingsPage.module.css';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(1)} ${units[i]}`;
}

function formatDateTime(date: Date): string {
  return new Date(date).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function SettingsPage() {
  const [storage, setStorage] = useState<StorageAdapter | null>(null);
  const [exportService, setExportService] = useState<ExportService | null>(null);
  const [importService, setImportService] = useState<ImportService | null>(null);
  const [scheduler, setScheduler] = useState<BackupScheduler | null>(null);

  // Backup schedule
  const [schedule, setSchedule] = useState<BackupSchedule>('disabled');
  const [lastBackup, setLastBackup] = useState<Date | null>(null);
  const [isOverdue, setIsOverdue] = useState(false);

  // Storage usage
  const [storageUsed, setStorageUsed] = useState(0);
  const [storageQuota, setStorageQuota] = useState(0);

  // Export
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Import
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize services
  useEffect(() => {
    let cancelled = false;
    createStorageAdapter().then((adapter) => {
      if (cancelled) return;
      setStorage(adapter);
      const es = new ExportService(adapter);
      setExportService(es);
      setImportService(new ImportService(adapter));
      setScheduler(new BackupScheduler(es));
    });
    return () => { cancelled = true; };
  }, []);

  // Load backup state and storage usage
  const loadState = useCallback(async () => {
    if (!scheduler || !storage) return;
    setSchedule(scheduler.getSchedule());
    setLastBackup(scheduler.getLastBackupTime());
    setIsOverdue(scheduler.isBackupOverdue());

    try {
      const usage = await storage.getStorageUsage();
      setStorageUsed(usage.used);
      setStorageQuota(usage.quota);
    } catch {
      // Storage usage may not be available in all environments
    }
  }, [scheduler, storage]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // --- Backup schedule ---
  const handleScheduleChange = async (newSchedule: BackupSchedule) => {
    if (!scheduler) return;
    await scheduler.setSchedule(newSchedule);
    setSchedule(newSchedule);
  };

  // --- Export all ---
  const handleExportAll = async () => {
    if (!exportService) return;
    setExporting(true);
    setExportMsg(null);
    try {
      const blob = await exportService.exportAll();
      const filename = exportService.generateFilename();
      triggerDownload(blob, filename);
      setExportMsg({ type: 'success', text: 'Export complete. File download started.' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setExportMsg({ type: 'error', text: msg });
    } finally {
      setExporting(false);
    }
  };

  // --- Export date range ---
  const handleExportRange = async () => {
    if (!exportService || !exportStartDate || !exportEndDate) return;
    setExporting(true);
    setExportMsg(null);
    try {
      const start = new Date(exportStartDate);
      const end = new Date(exportEndDate);
      if (start > end) {
        setExportMsg({ type: 'error', text: 'Start date must be before end date.' });
        return;
      }
      const blob = await exportService.exportDateRange(start, end);
      const filename = exportService.generateFilename();
      triggerDownload(blob, filename);
      setExportMsg({ type: 'success', text: 'Date range export complete.' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setExportMsg({ type: 'error', text: msg });
    } finally {
      setExporting(false);
    }
  };

  // --- Import ---
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setImportFile(file);
    setImportResult(null);
    setImportError('');
  };

  const handleImport = async () => {
    if (!importService || !importFile) return;
    setImporting(true);
    setImportResult(null);
    setImportError('');
    try {
      const result = await importService.importFromFile(importFile);
      if (result.success) {
        setImportResult(result);
      } else {
        setImportError(result.errors.join('. '));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Import failed';
      setImportError(msg);
    } finally {
      setImporting(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setImportFile(null);
    }
  };

  // Storage percentage
  const storagePercent = storageQuota > 0 ? (storageUsed / storageQuota) * 100 : 0;
  const storageNearFull = storagePercent >= 90;

  let progressBarClass = styles.progressBarFill;
  if (storagePercent >= 95) {
    progressBarClass = styles.progressBarFillCritical;
  } else if (storagePercent >= 90) {
    progressBarClass = styles.progressBarFillWarning;
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Settings</h1>

      {/* Backup Schedule */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Backup Schedule</h2>
        <select
          className={styles.scheduleSelect}
          value={schedule}
          onChange={(e) => handleScheduleChange(e.target.value as BackupSchedule)}
          aria-label="Backup schedule"
        >
          <option value="disabled">Disabled</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="after-workout">After Each Workout</option>
        </select>
      </div>

      {/* Last Backup */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Last Backup</h2>
        <p className={styles.backupInfo}>
          {lastBackup ? (
            <>Last backup: <span className={styles.backupDate}>{formatDateTime(lastBackup)}</span></>
          ) : (
            'No backups yet'
          )}
        </p>
        {isOverdue && (
          <div className={styles.overdueWarning} role="alert">
            <span aria-hidden="true">⚠️</span>
            No backup in the last 7 days. Consider exporting your data.
          </div>
        )}
      </div>

      {/* Storage Usage */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Storage Usage</h2>
        <div className={styles.storageRow}>
          <span>{formatBytes(storageUsed)} used</span>
          <span>{storageQuota > 0 ? `${storagePercent.toFixed(1)}%` : 'N/A'}</span>
        </div>
        <div className={styles.progressBarTrack} role="progressbar" aria-valuenow={Math.round(storagePercent)} aria-valuemin={0} aria-valuemax={100} aria-label="Storage usage">
          <div className={progressBarClass} style={{ width: `${Math.min(storagePercent, 100)}%` }} />
        </div>
        {storageNearFull && (
          <div className={styles.storageWarning} role="alert">
            <span aria-hidden="true">⚠️</span>
            Storage is nearly full. Export and clear old data to free space.
          </div>
        )}
      </div>

      {/* Export */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Export Data</h2>
        <div className={styles.exportRow}>
          <button
            className={styles.btnPrimary}
            onClick={handleExportAll}
            disabled={exporting || !exportService}
            aria-label="Export all data"
          >
            Export All
          </button>
        </div>

        <div className={styles.dateRangeRow}>
          <input
            type="date"
            className={styles.dateInput}
            value={exportStartDate}
            onChange={(e) => setExportStartDate(e.target.value)}
            aria-label="Export start date"
          />
          <input
            type="date"
            className={styles.dateInput}
            value={exportEndDate}
            onChange={(e) => setExportEndDate(e.target.value)}
            aria-label="Export end date"
          />
          <button
            className={styles.btnSecondary}
            onClick={handleExportRange}
            disabled={exporting || !exportStartDate || !exportEndDate || !exportService}
            aria-label="Export date range"
          >
            Export Range
          </button>
        </div>

        {exportMsg && (
          <div className={exportMsg.type === 'success' ? styles.successMsg : styles.errorMsg} role="alert">
            <span aria-hidden="true">{exportMsg.type === 'success' ? '✅' : '❌'}</span>
            {exportMsg.text}
          </div>
        )}
      </div>

      {/* Import */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Import Data</h2>
        <div className={styles.fileInputWrapper}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className={styles.fileInput}
            onChange={handleFileChange}
            aria-label="Select backup file to import"
          />
        </div>
        <button
          className={styles.btnPrimary}
          onClick={handleImport}
          disabled={importing || !importFile || !importService}
          aria-label="Import data"
        >
          {importing ? 'Importing…' : 'Import'}
        </button>

        {importResult && (
          <div className={styles.successMsg} role="alert">
            <span aria-hidden="true">✅</span>
            Imported {importResult.recordsImported} records ({importResult.duplicatesSkipped} duplicates skipped).
          </div>
        )}
        {importError && (
          <div className={styles.errorMsg} role="alert">
            <span aria-hidden="true">❌</span>
            {importError}
          </div>
        )}
      </div>
    </div>
  );
}
