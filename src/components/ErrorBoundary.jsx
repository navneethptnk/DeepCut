import { Component } from 'react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#000000] px-4 text-center text-white">
          <div className="max-w-sm border border-[#1A1A1A] bg-[#000000] p-8">
            <p className="font-display text-xl font-bold">Something went wrong</p>
            <p className="mt-2 text-xs text-[#888888]">
              Your saved archive is safe in your cloud vault. Reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 border border-[#FF2A2A] bg-[#E50914] px-5 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
            >
              Reload DeepCut
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
