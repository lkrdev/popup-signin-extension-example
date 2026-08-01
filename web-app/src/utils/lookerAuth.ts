/**
 * Checks if the user has an active Looker browser session.
 * Hitting `/embed/preload` with credentials will either succeed (200)
 * or redirect to the login page (which causes a CORS block or redirect status).
 */
export const checkLookerSession = async (lookerUrl: string): Promise<boolean> => {
  try {
    const response = await fetch(`${lookerUrl}/embed/preload`, {
      method: 'GET',
      credentials: 'include', // Crucial to include Looker session cookies
      redirect: 'manual',     // Prevent automatically following redirects
    });

    // If Looker redirects to the login screen, manual redirect mode returns type 'opaqueredirect'
    if (response.type === 'opaqueredirect' || response.status === 302 || response.status === 301) {
      console.log('[Looker Auth Check] Inactive session detected (redirected to login)');
      return false;
    }

    if (response.ok) {
      console.log('[Looker Auth Check] Active session detected');
      return true;
    }

    return false;
  } catch (error) {
    // If the browser blocks the redirect due to CORS, it will throw a Network Error (TypeError).
    // This indicates that the session is inactive and Looker is trying to show the login screen.
    console.log('[Looker Auth Check] Session check failed, user likely unauthenticated:', error);
    return false;
  }
};
