import React, { Component, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-[300px] flex items-center justify-center p-6 bg-slate-50 rounded-xl border border-slate-200 my-4">
          <div className="max-w-md w-full bg-white rounded-xl border border-rose-200 shadow-xl p-6 flex flex-col items-center text-center gap-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 animate-bounce" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                {this.props.fallbackTitle || "Modülde Beklenmeyen Bir Hata Oluştu"}
              </h2>
              <p className="text-xs text-slate-500">
                Bu modül yüklenirken geçici bir istisna oluştu. Veri kaybını önlemek için güvenli kurtarma modunu kullanabilirsiniz.
              </p>
              {this.state.error && (
                <div className="mt-2 p-2 rounded bg-slate-100 text-[10px] font-mono text-rose-700 text-left overflow-x-auto max-h-24">
                  {this.state.error.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sayfayı Yeniden Yükle ve Kurtar</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
