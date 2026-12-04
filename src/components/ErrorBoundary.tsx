import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF8F2] text-[#0D3B2E] flex items-center justify-center p-6 text-center">
          <div className="max-w-md space-y-4 border border-[#A98743]/30 p-8 bg-white/70">
            <h1 className="font-serif text-2xl font-medium">
              Something went wrong
            </h1>
            <p className="text-sm text-[#4A5752]">
              Please refresh the page to continue viewing the invitation.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="relative px-7 py-3 rounded-full liquid-glass-base liquid-glass-emerald text-xs tracking-[0.2em] uppercase font-medium cursor-pointer"
            >
              <span className="relative z-10">Reload Page</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
