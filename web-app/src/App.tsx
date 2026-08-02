import { useEffect, useState, useRef } from 'react'
import { LookerEmbedSDK } from '@looker/embed-sdk'

export default function App() {
  const [authStatus, setAuthStatus] = useState<'idle' | 'checking' | 'unauthenticated' | 'authenticated'>('idle')
  const [activeTab, setActiveTab] = useState<'home' | 'dashboard'>('home')
  const [error, setError] = useState<string | null>(null)
  const dashboardRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<Window | null>(null)

  const lookerUrl = import.meta.env.VITE_LOOKER_URL
  const lookerProject = import.meta.env.VITE_LOOKER_PROJECT
  const lookerAppId = import.meta.env.VITE_LOOKER_APP_ID
  const dashboardId = Number(import.meta.env.VITE_DASHBOARD_ID || 1)

  const handleLoginClick = () => {
    const width = 600
    const height = 700
    const left = window.screen.width / 2 - width / 2
    const top = window.screen.height / 2 - height / 2
    const authUrl = `${lookerUrl}/spartan/${lookerProject}::${lookerAppId}`

    console.log('Opening Looker authentication popup at:', authUrl)
    const popup = window.open(
      authUrl,
      'LookerAuthenticationPopup',
      `width=${width},height=${height},top=${top},left=${left},resizable=yes,scrollbars=yes`
    )
    popupRef.current = popup
    return popup
  }

  // 1. Run silent background check on mount using a plain hidden iframe pointing to Spartan
  useEffect(() => {
    LookerEmbedSDK.init(lookerUrl)
    setAuthStatus('checking')
    const controller = new AbortController()

    const checkSession = () => {
      return new Promise<boolean>((resolve) => {
        let resolved = false
        const iframe = document.createElement('iframe')
        let timeoutId: ReturnType<typeof setTimeout> | null = null

        const cleanup = () => {
          window.removeEventListener('message', handleMessage)
          if (timeoutId) {
            clearTimeout(timeoutId)
          }
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe)
          }
          controller.signal.removeEventListener('abort', handleAbort)
        }

        const handleAbort = () => {
          console.log('[Looker Auth Check] Session check aborted by caller.')
          if (!resolved) {
            resolved = true
            cleanup()
            resolve(false)
          }
        }

        controller.signal.addEventListener('abort', handleAbort)

        const handleMessage = (event: MessageEvent) => {
          if (event.data && event.data.status === 'LOOKER_AUTH_SUCCESS') {
            console.log('[Looker Auth Check] Received active session confirmation from hidden iframe.')
            if (!resolved) {
              resolved = true
              cleanup()
              resolve(true)
            }
          }
        }

        window.addEventListener('message', handleMessage)

        console.log('[Looker Auth Check] Starting background session check via Spartan iframe...')

        // Style iframe off-screen
        iframe.style.position = 'absolute'
        iframe.style.width = '1px'
        iframe.style.height = '1px'
        iframe.style.opacity = '0'
        iframe.style.pointerEvents = 'none'
        iframe.style.left = '-9999px'
        iframe.style.top = '-9999px'
        iframe.style.border = 'none'

        iframe.src = `${lookerUrl}/embed/extensions/${lookerProject}::${lookerAppId}`
        document.body.appendChild(iframe)

        // Timeout fallback: if unauthenticated, Looker redirects to /login which is blocked by X-Frame-Options
        timeoutId = setTimeout(() => {
          if (!resolved) {
            console.log('[Looker Auth Check] Hidden iframe check timed out. Assuming session inactive.')
            resolved = true
            cleanup()
            resolve(false)
          }
        }, 3000)
      })
    }

    const runCheck = async () => {
      const isSessionActive = await checkSession()
      if (controller.signal.aborted) return
      if (isSessionActive) {
        setAuthStatus('authenticated')
      } else {
        setAuthStatus('unauthenticated')
      }
    }

    runCheck()

    return () => {
      controller.abort()
    }
  }, [lookerUrl, lookerProject, lookerAppId])

  // 2. Auto-close popup when authenticated
  useEffect(() => {
    if (authStatus === 'authenticated' && popupRef.current && !popupRef.current.closed) {
      console.log('User is authenticated, closing popup window...')
      popupRef.current.close()
      popupRef.current = null
    }
  }, [authStatus])

  // 3. Listen for authentication success message from the popup
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.status === 'LOOKER_AUTH_SUCCESS') {
        console.log('Received LOOKER_AUTH_SUCCESS message from popup!')
        setAuthStatus('authenticated')
      }
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [lookerUrl])

  // 4. Handle Tab Clicking (popup triggers synchronously to bypass blocker if unauthenticated)
  const handleTabClick = (tab: 'home' | 'dashboard') => {
    setActiveTab(tab)
    if (tab === 'dashboard') {
      if (authStatus === 'unauthenticated') {
        // Trigger popup synchronously inside click handler to bypass popup blockers
        handleLoginClick()
        setError('Looker session is inactive. A login window has been opened.')
      } else if (authStatus === 'idle' || authStatus === 'checking') {
        setError('Checking Looker session. Please wait...')
      } else {
        setError(null)
      }
    }
  }

  // 5. Render/Embed Looker Dashboard when authenticated and active tab is dashboard
  useEffect(() => {
    if (authStatus !== 'authenticated' || activeTab !== 'dashboard') return

    let active = true
    if (dashboardRef.current) {
      dashboardRef.current.innerHTML = ''
    }

    const loadDashboard = async () => {
      try {
        console.log(`Embedding Looker Dashboard ${dashboardId}...`)
        const builder = LookerEmbedSDK.createDashboardWithId(dashboardId)
          .appendTo(dashboardRef.current!)
          .withClassName('looker-embed-iframe')
          .withParams({
            theme: 'dark'
          })

        const dashboard = builder.build()
        await dashboard.connect()
        console.log('Successfully connected and loaded Looker Dashboard!')
      } catch (err: any) {
        console.warn('Looker embedding connection failed:', err.message || err)
        if (active) {
          setAuthStatus('unauthenticated')
          setError('Failed to connect to the Looker dashboard. Please try connecting your session again.')
        }
      }
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [authStatus, activeTab, dashboardId])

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
          zIndex: 20
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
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
              Portal Looker Viewer
            </h2>
          </div>

          {/* Tabs */}
          <nav style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => handleTabClick('home')}
              className={activeTab === 'home' ? 'gradient-btn' : 'glass-btn'}
              style={{
                padding: '6px 16px',
                borderRadius: '6px',
                fontSize: '0.9rem',
                fontWeight: 500,
                cursor: 'pointer',
                border: 'none',
                background: activeTab === 'home' ? undefined : 'rgba(255,255,255,0.05)',
                color: '#fff'
              }}
            >
              Home
            </button>
            <button
              onClick={() => handleTabClick('dashboard')}
              className={activeTab === 'dashboard' ? 'gradient-btn' : 'glass-btn'}
              style={{
                padding: '6px 16px',
                borderRadius: '6px',
                fontSize: '0.9rem',
                fontWeight: 500,
                cursor: 'pointer',
                border: 'none',
                background: activeTab === 'dashboard' ? undefined : 'rgba(255,255,255,0.05)',
                color: '#fff'
              }}
            >
              Dashboard
            </button>
          </nav>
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
            <span style={{ fontSize: '0.875rem', color: '#fbbf24', fontWeight: 500 }}>Checking session...</span>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main style={{ flex: 1, position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
        {/* Welcome Screen on Home Tab */}
        {activeTab === 'home' && (
          <div className="glass-panel" style={{ maxWidth: '600px', width: '90%', padding: '40px', textAlign: 'center' }}>
            <h1 className="gradient-text" style={{ fontSize: '2.5rem', margin: '0 0 16px 0', fontWeight: 800 }}>Welcome to the Portal</h1>
            <p style={{ color: '#9ca3af', fontSize: '1.1rem', lineHeight: 1.6, margin: '0 0 32px 0' }}>
              This portal demonstrates secure SSO embedding of Looker dashboards.
              Authentication status is monitored seamlessly in the background.
            </p>
            <button className="gradient-btn" onClick={() => handleTabClick('dashboard')} style={{ padding: '12px 32px', borderRadius: '10px', fontSize: '1.1rem' }}>
              Go to Dashboard
            </button>
          </div>
        )}

        {/* Loading Overlay */}
        {activeTab === 'dashboard' && authStatus === 'checking' && (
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
        {activeTab === 'dashboard' && authStatus === 'unauthenticated' && (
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
        {activeTab === 'dashboard' && (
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
        )}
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
