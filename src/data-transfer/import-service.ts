import type { StorageAdapter } from '../storage/storage-adapter';
import type { ExportData, ImportResult, ValidationResult } from '../models/export-schema';
import { SCHEMA_VERSION } from '../models/export-schema';

const SUPPORTED_VERSIONS = [SCHEMA_VERSION];

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export class ImportService {
  constructor(private storage: StorageAdapter) {}

  async validateImportFile(file: File): Promise<ValidationResult> {
    const errors: string[] = [];

    let text: string;
    try {
      text = await readFileAsText(file);
    } catch {
      return { valid: false, schemaVersion: null, errors: ['Failed to read file'] };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { valid: false, schemaVersion: null, errors: ['File is not valid JSON'] };
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { valid: false, schemaVersion: null, errors: ['File content is not a valid object'] };
    }

    const obj = parsed as Record<string, unknown>;

    if (!('schemaVersion' in obj) || typeof obj.schemaVersion !== 'string') {
      return { valid: false, schemaVersion: null, errors: ['Missing or invalid schemaVersion field'] };
    }

    const schemaVersion = obj.schemaVersion;

    if (!SUPPORTED_VERSIONS.includes(schemaVersion)) {
      return {
        valid: false,
        schemaVersion,
        errors: [`Unrecognized schema version "${schemaVersion}". Supported versions: ${SUPPORTED_VERSIONS.join(', ')}`],
      };
    }

    if (!obj.data || typeof obj.data !== 'object') {
      errors.push('Missing or invalid data field');
    }

    return {
      valid: errors.length === 0,
      schemaVersion,
      errors,
    };
  }

  async importFromFile(file: File): Promise<ImportResult> {
    const validation = await this.validateImportFile(file);

    if (!validation.valid) {
      return {
        success: false,
        recordsImported: 0,
        duplicatesSkipped: 0,
        errors: validation.errors,
      };
    }

    const text = await readFileAsText(file);
    const exportData: ExportData = JSON.parse(text);

    return this.storage.importAll(exportData, 'merge');
  }
}
