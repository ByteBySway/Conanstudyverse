import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';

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
      message: formatFirestoreErrorForUi(error, 'An unexpected error occurred.'),
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-[#03050c] p-6 text-[#f5f7ff]">
          <div className="max-w-md rounded-2xl border border-white/15 bg-[#080d1c] p-6 text-center shadow-2xl">
            <AlertTriangle className="mx-auto h-8 w-8 text-indigo-300" aria-hidden="true" />
            <h1 className="font-display mt-3 text-2xl font-semibold tracking-tight">CONAN AI</h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Something interrupted the view. Refresh to restore the experience.
            </p>
            {this.state.message && (
              <p className="mt-3 rounded-lg border border-white/10 bg-[#03050c] p-2.5 text-[11px] text-rose-300 break-words">
                {this.state.message.slice(0, 180)}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#03050c] transition-colors hover:bg-indigo-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reload CONAN AI</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
