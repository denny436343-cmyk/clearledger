import type { ClearLedgerApi } from './domain';

declare global {
  interface Window {
    clearledger: ClearLedgerApi;
  }
}

export {};
