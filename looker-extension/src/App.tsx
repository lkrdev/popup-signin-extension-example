import React, { useEffect, useState } from 'react'

export const App: React.FC = () => {
  const [countdown, setCountdown] = useState(3)

  useEffect(() => {
    // ponytail: remove default browser/iframe margins
    document.body.style.margin = document.body.style.padding = '0'
    if (document.documentElement) {
      document.documentElement.style.margin = document.documentElement.style.padding = '0'
    }

    const message = { status: 'LOOKER_AUTH_SUCCESS' }
    
    // Try posting to window.opener (for popup flow)
    if (window.opener) {
      try {
        window.opener.postMessage(message, '*')
      } catch (e) {
        console.error('Failed to postMessage to window.opener', e)
      }
    }
    
    // Try posting to window.parent safely (for iframe check flow)
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(message, '*')
      } catch (e) {
        console.error('Failed to postMessage to window.parent', e)
      }
    }

    // Try posting to window.top safely (for nested iframe check flow)
    if (window.top && window.top !== window) {
      try {
        window.top.postMessage(message, '*')
      } catch (e) {
        console.error('Failed to postMessage to window.top', e)
      }
    }
    
    // Try posting to window.top.opener safely
    let topOpener: Window | null = null
    try {
      if (window.top) {
        topOpener = window.top.opener
      }
    } catch (e) {
      console.warn('Cannot access window.top.opener due to cross-origin restrictions', e)
    }

    if (topOpener) {
      try {
        topOpener.postMessage(message, '*')
      } catch (e) {
        console.error('Failed to postMessage to window.top.opener', e)
      }
    }
  }, [])

  useEffect(() => {
    if (countdown <= 0) {
      try {
        if (window.top && window.top !== window) {
          window.top.close()
        } else {
          window.close()
        }
      } catch (e) {
        console.error('Failed to close popup window', e)
      }
      return
    }

    const timer = setTimeout(() => {
      setCountdown(prev => prev - 1)
    }, 1000)

    return () => clearTimeout(timer)
  }, [countdown])

  return (
    <div style={{ 
      padding: '40px', 
      fontFamily: 'system-ui, -apple-system, sans-serif', 
      textAlign: 'center',
      backgroundColor: '#0b0f19',
      color: '#f3f4f6',
      height: '100vh',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center'
    }}>
      <div style={{
        width: '64px',
        height: '64px',
        borderRadius: '50%',
        background: 'rgba(16, 185, 129, 0.1)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: '24px',
      }}>
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.5">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <h2 style={{ margin: '0 0 8px 0', fontSize: '1.5rem', fontWeight: 600 }}>Authentication Successful</h2>
      <p style={{ margin: 0, color: '#9ca3af', fontSize: '1rem' }}>
        Okay, you successfully logged in. Closing in {countdown} second{countdown !== 1 ? 's' : ''}...
      </p>
    </div>
  )
}
