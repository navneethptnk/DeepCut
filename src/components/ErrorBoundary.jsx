import { Component } from 'react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('DeepCut runtime error:', error, info?.componentStack)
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
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="border border-[#FF2A2A] bg-[#E50914] px-5 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
              >
                Reload DeepCut
              </button>
              {typeof window !== 'undefined' && window.location.pathname !== '/' && (
                <button
                  type="button"
                  onClick={() => window.location.assign('/')}
                  className="border border-[#242424] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white"
                >
                  Go to Cinema
                </button>
              )}
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
