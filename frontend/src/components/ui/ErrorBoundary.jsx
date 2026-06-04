import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    if (this.props.onError) {
      this.props.onError(error, info);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="page-container" style={{ padding: 24 }}>
          <div className="card-surface" style={{ padding: 18 }}>
            <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
            <p style={{ color: '#94a3b8' }}>
              An unexpected error occurred while rendering this page.
            </p>
            {this.state.error?.message ? (
              <pre style={{ whiteSpace: 'pre-wrap', color: '#fca5a5' }}>{this.state.error.message}</pre>
            ) : null}
            <button className="btn btn-primary" type="button" onClick={this.handleReset}>
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
