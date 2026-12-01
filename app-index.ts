import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';

// Web Awesome global styles + theme (replaces the Shoelace theme stylesheets).
import '@awesome.me/webawesome/dist/styles/webawesome.css';
// Point Web Awesome at a hosted copy of its assets (icons, etc.) since the
// components are bundled by Vite and aren't colocated with their assets.
import { setBasePath } from '@awesome.me/webawesome/dist/webawesome.js';
setBasePath('https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@3.10.0/dist');

import './pages/app-home/app-home';
import './components/header';
import { router } from './router';

import { appIndexStyles } from './app-index.styles';

@customElement('app-index')
export class AppIndex extends LitElement {
  static styles = [appIndexStyles];

  @state()
  private apiMessage = 'Checking ClinicFlow API...';

  firstUpdated() {
    router.addEventListener('route-changed', () => {
      const transitionDocument = document as Document & {
        startViewTransition?: (callback: () => void) => unknown;
      };
      if (transitionDocument.startViewTransition) {
        transitionDocument.startViewTransition(() => this.requestUpdate());
      } else {
        this.requestUpdate();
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