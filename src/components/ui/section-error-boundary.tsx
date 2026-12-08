import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';

interface SectionErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  title?: string;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class SectionErrorBoundary extends Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  state: SectionErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): SectionErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Sahifani ko‘rsatishda kutilmagan xatolik yuz berdi',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[SectionErrorBoundary]', error, info.componentStack);
  }

  componentDidUpdate(prevProps: SectionErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex flex-col items-center justify-center min-h-[280px] p-6 rounded-xl border border-destructive/30 bg-card text-center space-y-3"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1 max-w-md">
            <h2 className="text-sm font-semibold text-foreground">
              {this.props.title || 'Ushbu bo‘limni yuklashda xatolik yuz berdi'}
            </h2>
            {this.state.errorMessage && (
              <p className="text-xs text-muted-foreground break-words">{this.state.errorMessage}</p>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={this.handleReset}>
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Qayta urinish
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
