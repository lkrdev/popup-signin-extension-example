import { useEffect, useState, useRef } from 'react'
import { LookerEmbedSDK } from '@looker/embed-sdk'

export default function App() {
  const [authStatus, setAuthStatus] = useState<'idle' | 'checking' | 'unauthenticated' | 'authenticated'>('idle')
  const [error, setError] = useState<string | null>(null)
  const dashboardRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<Window | null>(null)

  useEffect(() => {
    // Initialize Looker Embed SDK
    const lookerUrl = import.meta.env.VITE_LOOKER_URL
    LookerEmbedSDK.init(lookerUrl)
    setAuthStatus('checking')
  }, [])

  // Auto-close popup when authenticated
  useEffect(() => {
    if (authStatus === 'authenticated' && popupRef.current && !popupRef.current.closed) {
      console.log('User is authenticated, closing popup window...')
      popupRef.current.close()
      popupRef.current = null
    }
  }, [authStatus])

  useEffect(() => {
    if (authStatus !== 'checking') return

    let active = true
    setError(null)
    let loaded = false

    // Clear previous dashboard if any
    if (dashboardRef.current) {
      dashboardRef.current.innerHTML = ''
    }

    const loadDashboard = async () => {
      try {
        const dashboardId = Number(import.meta.env.VITE_DASHBOARD_ID || 1)
        console.log(`Attempting to embed Looker Dashboard ${dashboardId}...`)
        
        // Create dashboard builder
        const builder = LookerEmbedSDK.createDashboardWithId(dashboardId)
          .appendTo(dashboardRef.current!)
          .withClassName('looker-embed-iframe')
          .withParams({
            theme: 'dark'
          })
          .on('dashboard:loaded', () => {
            console.log('dashboard:loaded event received!')
            loaded = true
          })

        const dashboard = builder.build()

        // Wait for connection handshake
        await dashboard.connect()

        // Wait up to 3 seconds for the dashboard:loaded event to confirm session is valid
        await new Promise<void>((resolve, reject) => {
          const checkLoaded = setInterval(() => {
            if (loaded) {
              clearInterval(checkLoaded)
              resolve()
            }
          }, 100)

          setTimeout(() => {
            clearInterval(checkLoaded)
            if (!loaded) {
              reject(new Error('Dashboard load timed out (likely unauthenticated)'))
            }
          }, 3000)
        })

        if (active) {
          console.log('Successfully connected and loaded Looker Dashboard!')
          setAuthStatus('authenticated')
        }
      } catch (err: any) {
        console.warn('Looker embedding connection failed:', err.message || err)
        if (active) {
          setAuthStatus('unauthenticated')
          setError('Looker session is inactive. Please log in to view the dashboard.')
        }
      }
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [authStatus])

  // Listen for authentication success message from the popup
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.status === 'LOOKER_AUTH_SUCCESS') {
        console.log('Received LOOKER_AUTH_SUCCESS message from popup!')
        setAuthStatus('checking')
      }
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [])

  const handleLoginClick = () => {
    const width = 600
    const height = 700
    const left = window.screen.width / 2 - width / 2
    const top = window.screen.height / 2 - height / 2

    // Spartan route URL targets the extension directly (or simply /login)
    const lookerUrl = import.meta.env.VITE_LOOKER_URL
    const lookerProject = import.meta.env.VITE_LOOKER_PROJECT
    const lookerAppId = import.meta.env.VITE_LOOKER_APP_ID
    const authUrl = `${lookerUrl}/spartan/${lookerProject}::${lookerAppId}`

    console.log('Opening Looker authentication popup at:', authUrl)
    popupRef.current = window.open(
      authUrl,
      'LookerAuthenticationPopup',
      `width=${width},height=${height},top=${top},left=${left},resizable=yes,scrollbars=yes`
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100vw', height: '100vh', boxSizing: 'border-box' }}>
      {/* Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '16px 32px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          background: 'rgba(11, 15, 25, 0.8)',
          backdropFilter: 'blur(8px)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '12px',
              height: '12px',
              borderRadius: '50%',
              backgroundColor:
                authStatus === 'authenticated'
                  ? '#10b981'
                  : authStatus === 'checking'
                  ? '#fbbf24'
                  : '#ef4444',
              boxShadow: `0 0 10px ${
                authStatus === 'authenticated'
                  ? '#10b981'
                  : authStatus === 'checking'
                  ? '#fbbf24'
                  : '#ef4444'
              }`,
            }}
          />
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600 }} className="gradient-text">
            Portal Looker Dashboard Viewer
          </h2>
        </div>

        <div>
          {authStatus === 'unauthenticated' && (
            <button className="gradient-btn" onClick={handleLoginClick} style={{ padding: '8px 20px', borderRadius: '8px' }}>
              Connect Looker Session
            </button>
          )}
          {authStatus === 'authenticated' && (
            <span style={{ fontSize: '0.875rem', color: '#10b981', fontWeight: 500 }}>Session Active</span>
          )}
          {authStatus === 'checking' && (
            <span style={{ fontSize: '0.875rem', color: '#fbbf24', fontWeight: 500 }}>Connecting...</span>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main style={{ flex: 1, position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
        {/* Loading Overlay */}
        {authStatus === 'checking' && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: 'rgba(11, 15, 25, 0.95)',
              zIndex: 10,
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                border: '3px solid rgba(255, 255, 255, 0.1)',
                borderTopColor: '#6366f1',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
                marginBottom: '16px',
              }}
            />
            <p style={{ margin: 0, fontSize: '1rem', color: '#9ca3af' }}>Connecting securely to Looker...</p>
            <style>{`
              @keyframes spin {
                to { transform: rotate(360deg); }
              }
            `}</style>
          </div>
        )}

        {/* Login Prompt Panel */}
        {authStatus === 'unauthenticated' && (
          <div
            className="glass-panel"
            style={{
              maxWidth: '480px',
              width: '90%',
              padding: '40px',
              textAlign: 'center',
              zIndex: 5,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.1)',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                marginBottom: '24px',
              }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '1.5rem', fontWeight: 700 }}>Connection Blocked</h3>
            <p style={{ margin: '0 0 32px 0', color: '#9ca3af', fontSize: '0.95rem', lineHeight: 1.6 }}>
              {error || 'Your Looker browser session is inactive or you are not logged in. Click below to establish a secure connection.'}
            </p>
            <button className="gradient-btn" onClick={handleLoginClick} style={{ padding: '12px 32px', borderRadius: '10px', fontSize: '1rem', width: '100%' }}>
              Connect with Looker
            </button>
          </div>
        )}

        {/* Looker Embed Container */}
        <div
          id="looker-dashboard-container"
          ref={dashboardRef}
          style={{
            width: '100%',
            height: '100%',
            backgroundColor: '#090d16',
            display: authStatus === 'authenticated' ? 'block' : 'none',
          }}
        />
      </main>

      {/* Global CSS Inject */}
      <style>{`
        .looker-embed-iframe {
          width: 100%;
          height: 100%;
          border: none;
        }
      `}</style>
    </div>
  )
}
