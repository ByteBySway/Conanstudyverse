import type { OverlayState } from './types';

interface PipPayload {
  statusLabel: string;
  caption: string;
  annotationCount: number;
  paused: boolean;
  muted: boolean;
}

interface DocumentPiPWindow {
  document: Document;
  addEventListener: (type: string, listener: () => void) => void;
  close: () => void;
  closed: boolean;
}

/**
 * DesktopOverlayService manages the transparent live screen annotation overlay
 * AND a genuine always-on-top Floating Companion window via the Document
 * Picture-in-Picture API when supported (desktop Chrome/Edge).
 * Uses safe DOM methods exclusively (no raw HTML injection).
 */
export class DesktopOverlayService {
  private pipWindow: DocumentPiPWindow | null = null;
  private state: OverlayState;

  private statusEl: HTMLElement | null = null;
  private captionEl: HTMLElement | null = null;
  private metaEl: HTMLElement | null = null;
  private pauseBtn: HTMLButtonElement | null = null;
  private muteBtn: HTMLButtonElement | null = null;

  constructor() {
    const pipSupported =
      typeof window !== 'undefined' &&
      'documentPictureInPicture' in window &&
      typeof (window as unknown as { documentPictureInPicture?: { requestWindow?: unknown } })
        .documentPictureInPicture?.requestWindow === 'function';

    this.state = {
      visible: true,
      opacity: 1,
      showLabels: true,
      clickThrough: true,
      pipOpen: false,
      pipSupported,
    };
  }

  getState(): OverlayState {
    return { ...this.state };
  }

  updateOverlay(patch: Partial<Pick<OverlayState, 'visible' | 'opacity' | 'showLabels' | 'clickThrough'>>): OverlayState {
    this.state = {
      ...this.state,
      ...patch,
      opacity:
        patch.opacity !== undefined
          ? Math.max(0.2, Math.min(1, patch.opacity))
          : this.state.opacity,
    };
    return this.getState();
  }

  async openFloatingOverlay(handlers: {
    onTogglePause: () => void;
    onToggleMute: () => void;
    onStop: () => void;
    onClosed: () => void;
  }): Promise<boolean> {
    if (!this.state.pipSupported) return false;
    if (this.pipWindow && !this.pipWindow.closed) return true;

    const api = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<DocumentPiPWindow>;
        };
      }
    ).documentPictureInPicture;
    if (!api) return false;

    const win = await api.requestWindow({ width: 340, height: 210 });
    this.pipWindow = win;
    this.state = { ...this.state, pipOpen: true };

    const doc = win.document;
    doc.body.style.margin = '0';
    doc.body.style.fontFamily = 'Inter, system-ui, -apple-system, sans-serif';
    doc.body.style.background = '#0A0A0D';
    doc.body.style.color = '#F4F4F5';
    doc.body.style.display = 'flex';
    doc.body.style.flexDirection = 'column';
    doc.body.style.justifyContent = 'space-between';
    doc.body.style.height = '100vh';
    doc.body.style.padding = '14px';
    doc.body.style.boxSizing = 'border-box';

    const header = doc.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.gap = '8px';

    const brand = doc.createElement('span');
    brand.textContent = 'CONAN NEURO LIVE';
    brand.style.fontSize = '11px';
    brand.style.fontWeight = '700';
    brand.style.letterSpacing = '0.12em';
    brand.style.color = '#10B981';

    const status = doc.createElement('span');
    status.textContent = 'LIVE';
    status.style.fontSize = '11px';
    status.style.color = '#A1A1AA';
    this.statusEl = status;

    header.appendChild(brand);
    header.appendChild(status);

    const body = doc.createElement('div');
    body.style.flex = '1';
    body.style.display = 'flex';
    body.style.flexDirection = 'column';
    body.style.justifyContent = 'center';
    body.style.gap = '6px';
    body.style.overflow = 'hidden';

    const caption = doc.createElement('p');
    caption.textContent = 'Sharing active. Speak anytime or interrupt to steer.';
    caption.style.margin = '0';
    caption.style.fontSize = '13px';
    caption.style.lineHeight = '1.45';
    caption.style.color = '#F4F4F5';
    this.captionEl = caption;

    const meta = doc.createElement('p');
    meta.textContent = '0 active annotations';
    meta.style.margin = '0';
    meta.style.fontSize = '11px';
    meta.style.color = '#A1A1AA';
    this.metaEl = meta;

    body.appendChild(caption);
    body.appendChild(meta);

    const controls = doc.createElement('div');
    controls.style.display = 'flex';
    controls.style.gap = '8px';

    const makeBtn = (label: string, bg: string, fg: string) => {
      const btn = doc.createElement('button');
      btn.textContent = label;
      btn.type = 'button';
      btn.style.flex = '1';
      btn.style.border = '1px solid #27272A';
      btn.style.borderRadius = '8px';
      btn.style.padding = '8px 10px';
      btn.style.background = bg;
      btn.style.color = fg;
      btn.style.fontSize = '12px';
      btn.style.fontWeight = '600';
      btn.style.cursor = 'pointer';
      return btn;
    };

    const pauseBtn = makeBtn('Pause', '#18181B', '#F4F4F5');
    pauseBtn.addEventListener('click', handlers.onTogglePause);
    this.pauseBtn = pauseBtn;

    const muteBtn = makeBtn('Mute', '#18181B', '#F4F4F5');
    muteBtn.addEventListener('click', handlers.onToggleMute);
    this.muteBtn = muteBtn;

    const stopBtn = makeBtn('Stop', '#7F1D1D', '#FEE2E2');
    stopBtn.addEventListener('click', () => {
      handlers.onStop();
      this.closeFloatingOverlay();
    });

    controls.appendChild(pauseBtn);
    controls.appendChild(muteBtn);
    controls.appendChild(stopBtn);

    doc.body.appendChild(header);
    doc.body.appendChild(body);
    doc.body.appendChild(controls);

    win.addEventListener('pagehide', () => {
      this.pipWindow = null;
      this.statusEl = null;
      this.captionEl = null;
      this.metaEl = null;
      this.pauseBtn = null;
      this.muteBtn = null;
      this.state = { ...this.state, pipOpen: false };
      handlers.onClosed();
    });

    return true;
  }

  syncFloatingOverlay(payload: PipPayload): void {
    if (!this.pipWindow || this.pipWindow.closed) return;
    if (this.statusEl) {
      this.statusEl.textContent = payload.statusLabel;
    }
    if (this.captionEl) {
      this.captionEl.textContent =
        payload.caption.slice(0, 180) || 'Listening to screen & voice…';
    }
    if (this.metaEl) {
      this.metaEl.textContent = `${payload.annotationCount} active annotation${
        payload.annotationCount === 1 ? '' : 's'
      }`;
    }
    if (this.pauseBtn) {
      this.pauseBtn.textContent = payload.paused ? 'Resume' : 'Pause';
    }
    if (this.muteBtn) {
      this.muteBtn.textContent = payload.muted ? 'Unmute' : 'Mute';
    }
  }

  closeFloatingOverlay(): void {
    if (this.pipWindow && !this.pipWindow.closed) {
      try {
        this.pipWindow.close();
      } catch {
        // ignore
      }
    }
    this.pipWindow = null;
    this.state = { ...this.state, pipOpen: false };
  }
}
