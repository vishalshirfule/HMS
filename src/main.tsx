import {StrictMode, lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Center} from '@astryxdesign/core/Center';
import {themes, defaultThemeSlug} from '../astryx-themes.js';
import './globals.css';
import {StoreProvider} from './store';
import App from './App';

// /portal is the patient self-service side; everything else is the staff app.
const PortalApp = lazy(() => import('./portal/PortalApp'));
const isPortal = window.location.pathname.replace(/\/+$/, '').startsWith('/portal');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme theme={themes[defaultThemeSlug as keyof typeof themes]}>
      {isPortal ? (
        <Suspense
          fallback={
            <Center minHeight="100vh">
              <Spinner label="Loading" />
            </Center>
          }>
          <PortalApp />
        </Suspense>
      ) : (
        <StoreProvider>
          <App />
        </StoreProvider>
      )}
    </Theme>
  </StrictMode>,
);
