import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Check, Copy, Home, RefreshCw } from 'lucide-react';
import { captureException } from '../lib/telemetry';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
  technicalDetails: string | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: null,
    technicalDetails: null,
    copied: false,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    const message = error?.message || 'Une erreur inattendue est survenue.';
    return {
      hasError: true,
      message,
      technicalDetails: [
        `Date : ${new Date().toISOString()}`,
        typeof window !== 'undefined' ? `URL : ${window.location.href}` : null,
        `Erreur : ${error?.name || 'Error'} — ${message}`,
        error?.stack ? `\nStack :\n${error.stack}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
      copied: false,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    captureException(error, {
      source: 'ErrorBoundary',
      componentStack: info.componentStack || undefined,
    });

    if (info.componentStack) {
      this.setState((prev) => ({
        technicalDetails: [prev.technicalDetails, `\nComposants :${info.componentStack}`]
          .filter(Boolean)
          .join('\n'),
      }));
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, message: null, technicalDetails: null, copied: false });
    window.location.assign('/');
  };

  handleCopyDetails = async () => {
    const details =
      this.state.technicalDetails || this.state.message || 'Une erreur inattendue est survenue.';
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(details);
        this.setState({ copied: true });
        window.setTimeout(() => {
          this.setState({ copied: false });
        }, 2500);
      }
    } catch {
      // Échec silencieux si le presse-papiers n'est pas autorisé
    }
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
          <div className="pt-1">
            <button
              type="button"
              onClick={() => void this.handleCopyDetails()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-hairline-strong hover:text-ink cursor-pointer"
            >
              {this.state.copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-sage" />
                  Détail technique copié
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copier le détail technique
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
