// @ts-ignore -- Lit must be installed as a project dependency for runtime bundling.
import { LitElement, html } from 'lit';

// Web Awesome global styles + theme (replaces the Shoelace theme stylesheets).
// @ts-ignore -- Vite can bundle this CSS even if TypeScript has no CSS declaration.
import '@awesome.me/webawesome/dist/styles/webawesome.css';
// Point Web Awesome at a hosted copy of its assets (icons, etc.) since the
// components are bundled by Vite and aren't colocated with their assets.
// @ts-ignore -- Web Awesome must be installed as a project dependency for runtime bundling.
import { setBasePath } from '@awesome.me/webawesome/dist/webawesome.js';
setBasePath('https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@3.10.0/dist');

// @ts-ignore -- TypeScript may not resolve side-effect-only component modules.
import './pages/app-home/app-home';
// @ts-ignore -- TypeScript may not resolve side-effect-only component modules.
import './components/header';
import { router } from './router';

import { appIndexStyles } from './app-index.styles';

export class AppIndex extends LitElement {
  static properties = {
    apiMessage: { state: true },
  };

  static styles = [appIndexStyles];

  private apiMessage = 'Checking ClinicFlow API...';

  firstUpdated() {
    router.addEventListener('route-changed', () => {
      const transitionDocument = document as Document & {
        startViewTransition?: (callback: () => void) => unknown;
      };
      if (transitionDocument.startViewTransition) {
        transitionDocument.startViewTransition(() =>
          (this as unknown as { requestUpdate: () => void }).requestUpdate(),
        );
      } else {
        (this as unknown as { requestUpdate: () => void }).requestUpdate();
      }
    });

    void this.checkApi();
  }

  private async checkApi(): Promise<void> {
    try {
      const response = await fetch('/api/hello');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      this.apiMessage = data.message ?? 'Connected to ClinicFlow API!';
    } catch (err) {
      this.apiMessage = 'Could not reach /api/hello';
      console.error('Error fetching /api/hello:', err);
    }
  }

  render() {
    return html`
      <div>${this.apiMessage}</div>
      ${router.render()}
    `;
  }
}

customElements.define('app-index', AppIndex as unknown as CustomElementConstructor);