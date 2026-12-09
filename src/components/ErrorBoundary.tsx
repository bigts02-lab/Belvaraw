import React from 'react';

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
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Belvaraw Raw Fashion Hub boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white flex items-center justify-center p-8">
          <div className="max-w-md w-full border border-[#E5E5E5] p-8 text-center">
            <p className="text-xs tracking-[0.2em] uppercase text-[#737373] mb-3">
              Belvaraw Raw Fashion Hub
            </p>
            <h1 className="text-xl font-semibold text-[#111111] mb-3">
              Something went wrong
            </h1>
            <p className="text-sm text-[#525252] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full sm:w-auto px-6 py-3 bg-[#111111] text-white text-xs tracking-[0.14em] uppercase hover:bg-[#262626] transition-colors cursor-pointer"
              >
                Reload Storefront
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const keys = [
                      'rfh_store_state_v1',
                      'rfh_currency_pref_v1',
                      'rfh_liked_products_v1',
                      'rfh_saved_shipping_v1',
                      'rfh_saved_addresses_v1',
                      'rfh_recent_order_ids_v1',
                    ];
                    for (const key of keys) {
                      window.localStorage.removeItem(key);
                    }
                  } catch {
                    // Ignore storage errors
                  }
                  window.location.href = '/store';
                }}
                className="w-full sm:w-auto px-5 py-3 border border-[#D4D4D8] text-[#111111] text-xs tracking-[0.14em] uppercase hover:border-[#111111] transition-colors cursor-pointer"
              >
                Reset Cache &amp; Open Store
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
