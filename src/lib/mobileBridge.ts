import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { LedgerRepository } from '../../electron/db/repository';
import type { ClearLedgerApi, FileOperationResult } from '../types/domain';
import { BrowserDatabaseConnection } from './mobileDb';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function triggerBrowserDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportFileNativeOrWeb(
  filename: string,
  payload: string | Uint8Array,
  mimeType: string,
): Promise<FileOperationResult> {
  if (Capacitor.isNativePlatform()) {
    const writeResult =
      typeof payload === 'string'
        ? await Filesystem.writeFile({
            path: filename,
            data: payload,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
          })
        : await Filesystem.writeFile({
            path: filename,
            data: bytesToBase64(payload),
            directory: Directory.Cache,
          });

    await Share.share({
      title: filename,
      url: writeResult.uri,
      dialogTitle: `Save or share ${filename}`,
    });
    return { filePath: writeResult.uri };
  }

  const blob =
    typeof payload === 'string'
      ? new Blob([payload], { type: mimeType })
      : new Blob([new Uint8Array(payload)], { type: mimeType });
  triggerBrowserDownload(filename, blob);
  return { filePath: filename };
}

function pickLocalFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    let settled = false;

    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };

    input.onchange = () => finish(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

let bridgeReadyPromise: Promise<void> | null = null;

/**
 * Ensures window.clearledger exists when running outside Electron (Android Capacitor / Web).
 */
export function ensureClearLedgerBridge(): Promise<void> {
  if (typeof window !== 'undefined' && window.clearledger) {
    return Promise.resolve();
  }
  if (!bridgeReadyPromise) {
    bridgeReadyPromise = (async () => {
      const conn = await BrowserDatabaseConnection.open();
      const repo = new LedgerRepository(conn);

      const api: ClearLedgerApi = {
        getOverview: async (month) => repo.getOverview(month),
        listTransactions: async (filter) => repo.listTransactions(filter),
        createTransaction: async (input) => repo.createTransaction(input),
        updateTransaction: async (input) => repo.updateTransaction(input),
        deleteTransaction: async (id) => repo.deleteTransaction(id),

        listAccounts: async (includeArchived) => repo.listAccounts(includeArchived),
        createAccount: async (input) => repo.createAccount(input),
        updateAccount: async (input) => repo.updateAccount(input),
        deleteAccount: async (id) => repo.deleteAccount(id),

        listCategories: async (includeArchived) => repo.listCategories(includeArchived),
        createCategory: async (input) => repo.createCategory(input),
        updateCategory: async (input) => repo.updateCategory(input),
        deleteCategory: async (id) => repo.deleteCategory(id),

        listBudgets: async (month) => repo.listBudgets(month),
        upsertBudget: async (input) => repo.upsertBudget(input),
        deleteBudget: async (id) => repo.deleteBudget(id),
        copyPreviousBudgets: async (targetMonth) => repo.copyPreviousBudgets(targetMonth),

        getSettings: async () => repo.getSettings(),
        updateSettings: async (partial) => repo.updateSettings(partial),
        getDatabaseInfo: async () => repo.getDatabaseInfo(),

        exportCsv: async (filter) => {
          const stamp = new Date().toISOString().slice(0, 10);
          const { csv, count } = repo.exportCsv(filter);
          const res = await exportFileNativeOrWeb(
            `clearledger-${stamp}.csv`,
            csv,
            'text/csv;charset=utf-8',
          );
          return { ...res, count };
        },

        importCsv: async (defaultAccountId) => {
          const file = await pickLocalFile('.csv,text/csv,text/plain');
          if (!file) return { canceled: true };
          const text = await file.text();
          const outcome = repo.importCsv(text, defaultAccountId);
          return {
            filePath: file.name,
            imported: outcome.imported,
            skipped: outcome.skipped,
            errors: outcome.errors,
          };
        },

        backupDatabase: async () => {
          const stamp = new Date().toISOString().slice(0, 10);
          const bytes = conn.exportBytes();
          return exportFileNativeOrWeb(
            `clearledger-backup-${stamp}.db`,
            bytes,
            'application/x-sqlite3',
          );
        },

        restoreDatabase: async () => {
          const file = await pickLocalFile('.db,.sqlite,.sqlite3,application/octet-stream');
          if (!file) return { canceled: true };
          const buf = await file.arrayBuffer();
          await conn.restoreFromBytes(new Uint8Array(buf));
          return { filePath: file.name };
        },

        seedSampleData: async () => repo.seedSampleData(),
        resetDatabase: async () => {
          conn.reset();
        },
      };

      window.clearledger = api;
    })();
  }
  return bridgeReadyPromise;
}
