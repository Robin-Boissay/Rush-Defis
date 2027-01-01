import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Une erreur inattendue est survenue.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('RushDéfis ErrorBoundary:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, message: null });
    window.location.assign('/');
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas px-4 text-ink">
        <div className="w-full max-w-md rounded-xl border border-hairline bg-surface p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-coral/35 bg-coral-soft text-coral">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-ink">
              Oups, une erreur s’est produite
            </h1>
            <p className="text-xs text-ink-secondary">
              Tes données enregistrées sont en sécurité. Recharge la page pour reprendre la session.
            </p>
            {this.state.message && (
              <p className="mt-2 rounded-lg border border-hairline bg-canvas px-3 py-2 font-mono-num text-[11px] text-coral break-words">
                {this.state.message}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2.5 font-display text-xs font-bold text-canvas transition-colors hover:bg-white cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Recharger
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center gap-2 rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            >
              <Home className="h-4 w-4" />
              Retour à l’accueil
            </button>
          </div>
        </div>
      </div>
    );
  }
}
