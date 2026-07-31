# Looker Extension Popup Authentication Example

Certain identity providers, such as Google OAuth, do not allow user authentication inside an iframe. When a user's Looker session is inactive, attempts to embed Looker content directly fail with browser security barriers like `X-Frame-Options: SAMEORIGIN`.

This repository shows how to handle this by redirecting the user to a Looker extension inside a popup window. Once the user logs in via their IDP in the popup, the extension automatically closes itself and signals the host page to reload the embedded dashboard.

## Architecture & Flow

```mermaid
sequenceDiagram
    participant Host as Host Web App
    participant SDK as Looker Embed SDK
    participant Iframe as Embed Iframe
    participant Popup as Looker Spartan Popup
    participant Ext as Looker Extension

    Host->>SDK: Initialize & attempt to embed Dashboard
    SDK->>Iframe: Load Dashboard URL
    Note over Iframe: If user is NOT logged in,<br/>Looker redirects to Login page (SAMEORIGIN)
    Iframe--xHost: Handshake fails/times out
    Host->>Host: Show "Connect Looker Session" visual cue
    Host->>Popup: Open window targeting "/spartan/<project_name>::<app_id>"
    Note over Popup: User logs in via Google/Okta/SailPoint in popup
    Popup->>Ext: Load Looker Extension
    Ext->>Host: window.top.opener.postMessage("LOOKER_AUTH_SUCCESS") (Optional/if permitted)
    Ext->>Popup: window.close()
    Host->>SDK: Polling connection check succeeds / receives postMessage
    Host->>SDK: Trigger reload/retry of Dashboard in main app
    SDK->>Iframe: Reload Dashboard
    Note over Iframe: Session is active, connection succeeds!
```

### Components

The `looker-extension/` directory contains a standard Looker extension built with React, TypeScript, and `@looker/extension-sdk-react`. It serves as the landing page after authentication completes. Once loaded, the extension displays a success message, sends a `postMessage` back to the host window, and closes itself.

The `web-app/` directory contains a standalone React and TypeScript application built with Vite and `@looker/embed-sdk`. It handles connection timeouts, prompts the user to authenticate if they are logged out, listens for the authentication success message, and automatically reloads the embedded dashboard.

---

## Getting Started

### 1. Configure the Looker Instance
To run the extension, your Looker instance must have the Extension Framework enabled.

1.  Log in to your Looker instance.
2.  Go to **Admin > Projects** and select or create your project.
3.  Add the [manifest.lkml](file:///usr/local/google/home/bryanweber/lkrdev/extension-redirect-create-url-as-me/looker-extension/manifest.lkml) file contents to your project's manifest:
    ```lookml
    application: popup-signin {
      label: "Pop-up Signin"
      url: "https://localhost:8080/bundle.js"
    }
    ```
4.  Commit and deploy the changes to production.
5.  Go to **Admin > Embed** on your Looker instance, make sure Embed SSO or Cookieless Embed is configured, and add your application's domain (`http://localhost:5173` for development) to the Embedded Domain Allowlist.

---

### 2. Configure Environment Variables
Inside the `web-app/` directory, copy `.env.example` to `.env`:
```bash
cp web-app/.env.example web-app/.env
```

Define these variables in the `.env` file:
- Set `VITE_LOOKER_URL` to your Looker instance URL.
- Set `VITE_LOOKER_PROJECT` to the Looker project name.
- Set `VITE_LOOKER_APP_ID` to the extension application ID (`popup-signin`).
- Set `VITE_DASHBOARD_ID` to the ID of the dashboard you want to load.

---

### 3. Run the Looker Extension (Development Server)

The Looker extension must run over HTTPS, which is already configured in the webpack setup.

```bash
cd looker-extension
npm install
npm run develop
```
This runs the webpack dev server on `https://localhost:8080/bundle.js`.

> [!NOTE]
> Because this server uses a self-signed developer SSL certificate, you must navigate to `https://localhost:8080/bundle.js` directly in your browser first and accept the security warning.

---

### 4. Run the Host Web App

```bash
cd web-app
npm install
npm run dev
```
This starts the Vite dev server on `http://localhost:5173`. Open this URL in your browser.

---

## Deployment

### Deploying the Host Web App to Google Cloud App Engine

The host web app (`web-app/`) can be deployed to Google App Engine standard environment:

1. **Build the Application**:
   Generate the production static assets:
   ```bash
   cd web-app
   npm run build
   ```

2. **Deploy using `gcloud`**:
   Ensure you are authenticated to Google Cloud and have an active project set up. Deploy with:
   ```bash
   gcloud app deploy --project=<YOUR_GCP_PROJECT_ID>
   ```
   *Note: This utilizes the `web-app/app.yaml` configuration to serve the static built SPA.*

3. **Update Looker Embed Domain Allowlist**:
   Add the deployed App Engine URL (e.g., `https://<YOUR_GCP_PROJECT_ID>.as.r.appspot.com`) to the **Embedded Domain Allowlist** under **Admin > Embed** on your Looker instance.
