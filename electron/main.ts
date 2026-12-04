import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CreateAccountInput,
  CreateCategoryInput,
  CreateTransactionInput,
  FileOperationResult,
  TransactionFilter,
  UpdateAccountInput,
  UpdateCategoryInput,
  UpdateTransactionInput,
  UpsertBudgetInput,
} from '../src/types/domain';
import { DatabaseConnection } from './db/connection';
import { LedgerRepository } from './db/repository';

let mainWindow: BrowserWindow | null = null;
let dbConnection: DatabaseConnection | null = null;
let repo: LedgerRepository | null = null;

function getRepo(): LedgerRepository {
  if (!repo) {
    throw new Error('Database is not initialized.');
  }
  return repo;
}

function getDbConnection(): DatabaseConnection {
  if (!dbConnection) {
    throw new Error('Database connection is not initialized.');
  }
  return dbConnection;
}

function registerIpcHandlers(): void {
  ipcMain.handle('ledger:getOverview', (_event, month: string) =>
    getRepo().getOverview(month),
  );

  ipcMain.handle('ledger:listTransactions', (_event, filter?: TransactionFilter) =>
    getRepo().listTransactions(filter),
  );
  ipcMain.handle('ledger:createTransaction', (_event, input: CreateTransactionInput) =>
    getRepo().createTransaction(input),
  );
  ipcMain.handle('ledger:updateTransaction', (_event, input: UpdateTransactionInput) =>
    getRepo().updateTransaction(input),
  );
  ipcMain.handle('ledger:deleteTransaction', (_event, id: number) =>
    getRepo().deleteTransaction(id),
  );

  ipcMain.handle('ledger:listAccounts', (_event, includeArchived?: boolean) =>
    getRepo().listAccounts(includeArchived),
  );
  ipcMain.handle('ledger:createAccount', (_event, input: CreateAccountInput) =>
    getRepo().createAccount(input),
  );
  ipcMain.handle('ledger:updateAccount', (_event, input: UpdateAccountInput) =>
    getRepo().updateAccount(input),
  );
  ipcMain.handle('ledger:deleteAccount', (_event, id: number) =>
    getRepo().deleteAccount(id),
  );

  ipcMain.handle('ledger:listCategories', (_event, includeArchived?: boolean) =>
    getRepo().listCategories(includeArchived),
  );
  ipcMain.handle('ledger:createCategory', (_event, input: CreateCategoryInput) =>
    getRepo().createCategory(input),
  );
  ipcMain.handle('ledger:updateCategory', (_event, input: UpdateCategoryInput) =>
    getRepo().updateCategory(input),
  );
  ipcMain.handle('ledger:deleteCategory', (_event, id: number) =>
    getRepo().deleteCategory(id),
  );

  ipcMain.handle('ledger:listBudgets', (_event, month: string) =>
    getRepo().listBudgets(month),
  );
  ipcMain.handle('ledger:upsertBudget', (_event, input: UpsertBudgetInput) =>
    getRepo().upsertBudget(input),
  );
  ipcMain.handle('ledger:deleteBudget', (_event, id: number) =>
    getRepo().deleteBudget(id),
  );
  ipcMain.handle('ledger:copyPreviousBudgets', (_event, targetMonth: string) =>
    getRepo().copyPreviousBudgets(targetMonth),
  );

  ipcMain.handle('ledger:getSettings', () => getRepo().getSettings());
  ipcMain.handle('ledger:updateSettings', (_event, partial: Partial<AppSettings>) =>
    getRepo().updateSettings(partial),
  );
  ipcMain.handle('ledger:getDatabaseInfo', () => getRepo().getDatabaseInfo());

  ipcMain.handle(
    'ledger:exportCsv',
    async (_event, filter?: TransactionFilter): Promise<FileOperationResult> => {
      const stamp = new Date().toISOString().slice(0, 10);
      const opts = {
        title: 'Export Ledger to CSV',
        defaultPath: path.join(app.getPath('documents'), `clearledger-${stamp}.csv`),
        filters: [{ name: 'CSV Files', extensions: ['csv'] }],
      };
      const result = mainWindow
        ? await dialog.showSaveDialog(mainWindow, opts)
        : await dialog.showSaveDialog(opts);
      if (result.canceled || !result.filePath) {
        return { canceled: true };
      }
      const { csv, count } = getRepo().exportCsv(filter);
      fs.writeFileSync(result.filePath, csv, 'utf8');
      return { filePath: result.filePath, count };
    },
  );

  ipcMain.handle(
    'ledger:importCsv',
    async (_event, defaultAccountId?: number): Promise<FileOperationResult> => {
      const opts: Electron.OpenDialogOptions = {
        title: 'Import Transactions from CSV',
        properties: ['openFile'],
        filters: [{ name: 'CSV Files', extensions: ['csv', 'txt'] }],
      };
      const result = mainWindow
        ? await dialog.showOpenDialog(mainWindow, opts)
        : await dialog.showOpenDialog(opts);
      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
      }
      const filePath = result.filePaths[0];
      const content = fs.readFileSync(filePath, 'utf8');
      const outcome = getRepo().importCsv(content, defaultAccountId);
      return {
        filePath,
        imported: outcome.imported,
        skipped: outcome.skipped,
        errors: outcome.errors,
      };
    },
  );

  ipcMain.handle('ledger:backupDatabase', async (): Promise<FileOperationResult> => {
    const stamp = new Date().toISOString().slice(0, 10);
    const opts = {
      title: 'Backup ClearLedger Database',
      defaultPath: path.join(app.getPath('documents'), `clearledger-backup-${stamp}.db`),
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    };
    const result = mainWindow
      ? await dialog.showSaveDialog(mainWindow, opts)
      : await dialog.showSaveDialog(opts);
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    getDbConnection().backupTo(result.filePath);
    return { filePath: result.filePath };
  });

  ipcMain.handle('ledger:restoreDatabase', async (): Promise<FileOperationResult> => {
    const opts: Electron.OpenDialogOptions = {
      title: 'Restore ClearLedger Database',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite', 'sqlite3'] }],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    const filePath = result.filePaths[0];
    getDbConnection().restoreFrom(filePath);
    return { filePath };
  });

  ipcMain.handle('ledger:seedSampleData', () => getRepo().seedSampleData());
  ipcMain.handle('ledger:resetDatabase', () => {
    getDbConnection().reset();
  });
}

function createWindow(): void {
  const preloadPath = path.join(__dirname, 'preload.js');
  const iconCandidates = [
    path.join(process.resourcesPath || '', 'icon.ico'),
    path.join(__dirname, '..', '..', 'build', 'icon.png'),
    path.join(__dirname, '..', '..', 'build', 'icon.ico'),
  ];
  const iconPath = iconCandidates.find((p) => p && fs.existsSync(p));

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'ClearLedger',
    icon: iconPath,
    backgroundColor: '#0e1318',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    const indexPath = path.join(__dirname, '..', '..', 'dist', 'index.html');
    void mainWindow.loadFile(indexPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function bootstrap(): Promise<void> {
  const userDataDir = app.getPath('userData');
  const dbPath = path.join(userDataDir, 'clearledger.db');
  dbConnection = await DatabaseConnection.open(dbPath);
  repo = new LedgerRepository(dbConnection);
  registerIpcHandlers();
  createWindow();
}

app.whenReady().then(() => {
  void bootstrap().catch((err) => {
    dialog.showErrorBox(
      'ClearLedger Startup Error',
      err instanceof Error ? err.message : String(err),
    );
    app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  dbConnection?.close();
});
