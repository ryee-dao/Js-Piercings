import { Component, type ReactNode } from 'react';

/** Keeps the demo frame alive when a look throws, and says what broke instead of going blank. */
export class Crash extends Component<{ children: ReactNode; onReset(): void }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="sh-crash" role="alert">
        <strong>This screen hit an error.</strong>
        <code>{this.state.error.message}</code>
        <button className="sh-btn" onClick={() => { this.props.onReset(); this.setState({ error: null }); }}>
          Reset the demo data and reload this screen
        </button>
      </div>
    );
  }
}
