import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ensureClearLedgerBridge } from './lib/mobileBridge';
import './index.css';

async function start() {
  await ensureClearLedgerBridge();
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void start().catch((err) => {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = `<div style="padding:24px;font-family:sans-serif;color:#dc2626;"><h2>ClearLedger failed to start</h2><p>${String(
      err instanceof Error ? err.message : err,
    )}</p></div>`;
  }
});
