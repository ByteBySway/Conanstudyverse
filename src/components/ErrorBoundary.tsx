import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#05070d] p-6 text-[#f4f1ea]">
          <div className="max-w-md rounded-2xl border border-[#e5c158]/35 bg-[#0a0d16] p-6 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-[#e5c158]" aria-hidden="true" />
            <h1 className="font-display mt-3 text-2xl font-semibold">STUDYVERSE</h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Something interrupted your study session. Refresh to restore your workspace.
            </p>
            {this.state.message && (
              <p className="mt-3 rounded-lg border border-white/10 bg-[#05070d] p-2.5 text-[11px] text-rose-300 break-words">
                {this.state.message.slice(0, 180)}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] hover:bg-[#ecd078]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reload STUDYVERSE</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
