import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { initAnalytics } from './lib/analytics.ts';
import { initCapacitorBridge } from './lib/capacitorBridge.ts';
import './index.css';

initAnalytics();
void initCapacitorBridge();

const rootElement = document.getElementById('root');

function renderBootFallback(reason: string) {
  if (!rootElement || rootElement.childElementCount > 0) return;

  const wrapper = document.createElement('div');
  wrapper.style.cssText =
    'min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;background:#050506;color:#fafafa;font-family:"Plus Jakarta Sans",system-ui,-apple-system,sans-serif;';

  const card = document.createElement('div');
  card.style.cssText =
    'max-width:420px;width:100%;padding:24px;border-radius:16px;border:1px solid rgba(255,255,255,0.12);background:#0f0f12;text-align:center;';

  const title = document.createElement('h1');
  title.textContent = 'CONAN AI';
  title.style.cssText = 'margin:0;font-size:22px;font-weight:600;letter-spacing:0.16em;';

  const desc = document.createElement('p');
  desc.textContent =
    'Unable to finish loading this session in your browser. Reload to restore the workspace.';
  desc.style.cssText = 'margin:10px 0 0;font-size:13px;line-height:1.5;color:#a1a1aa;';

  const detail = document.createElement('p');
  detail.textContent = reason.slice(0, 180);
  detail.style.cssText =
    'margin:12px 0 0;padding:10px;border-radius:8px;background:#050506;border:1px solid rgba(255,255,255,0.08);font-size:11px;color:#fda4af;word-break:break-word;';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Reload CONAN AI';
  btn.style.cssText =
    'margin-top:16px;padding:10px 18px;border-radius:10px;border:none;background:#fafafa;color:#09090b;font-size:12px;font-weight:600;cursor:pointer;';
  btn.onclick = () => window.location.reload();

  card.append(title, desc);
  if (reason) card.appendChild(detail);
  card.appendChild(btn);
  wrapper.appendChild(card);
  rootElement.replaceChildren(wrapper);
}

window.addEventListener('error', (event) => {
  if (rootElement && rootElement.childElementCount === 0) {
    renderBootFallback(event.message || 'Runtime loading error');
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (rootElement && rootElement.childElementCount === 0) {
    const msg =
      event.reason instanceof Error
        ? event.reason.message
        : String(event.reason || 'Module loading failed');
    renderBootFallback(msg);
  }
});

if (rootElement) {
  try {
    createRoot(rootElement).render(
      <ErrorBoundary>
        <App />
        <OfflineIndicator />
      </ErrorBoundary>,
    );
  } catch (err) {
    renderBootFallback(err instanceof Error ? err.message : 'Unable to start app');
  }
}
