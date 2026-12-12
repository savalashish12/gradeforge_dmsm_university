import { Component, type ReactNode } from "react";
import ServerErrorPage from "../pages/ServerErrorPage";

/** Catches render crashes anywhere below it and shows the 500 page. */
export default class ErrorBoundary extends Component<
  { onHome: () => void; children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    // Local-first: log to console for diagnostics; a prod build would report.
    console.error("GradeForge UI crash:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      const reset = () => this.setState({ error: null });
      return (
        <ServerErrorPage
          detail={this.state.error.message}
          onRetry={reset}
          onHome={() => {
            reset();
            this.props.onHome();
          }}
        />
      );
    }
    return this.props.children;
  }
}
