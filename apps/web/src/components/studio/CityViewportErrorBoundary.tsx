"use client";

import React from "react";

interface State {
  hasError: boolean;
  message: string;
}

export class CityViewportErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-surface-inset p-6 text-center">
          <div className="max-w-md space-y-2 panel-card p-5">
            <h3 className="text-sm font-semibold text-ink-primary">
              3D WebGL Viewport Unavailable
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Your browser or GPU context could not initialize WebGL ({this.state.message || "context error"}).
              You can still inspect, edit, validate, simulate, and export every city entity from the hierarchy and inspector panels.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="btn-secondary mt-2"
            >
              Retry 3D Viewport
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
