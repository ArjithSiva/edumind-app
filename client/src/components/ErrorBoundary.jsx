import { Component } from "react";

/**
 * Catches render errors so one broken screen shows a recovery card
 * instead of a blank white page.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[ErrorBoundary]", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ maxWidth: 460, margin: "64px auto", padding: 20, textAlign: "center" }}>
        <h2 style={{ marginBottom: 8 }}>Something went wrong on this screen</h2>
        <p className="muted" style={{ marginBottom: 16 }}>
          Your data is safe. Try again, or reload the app.
        </p>
        <div className="row" style={{ justifyContent: "center", gap: 10 }}>
          <button type="button" className="btn" onClick={() => this.setState({ error: null })}>Try again</button>
          <button type="button" className="btn ghost" onClick={() => window.location.reload()}>Reload app</button>
        </div>
      </div>
    );
  }
}
