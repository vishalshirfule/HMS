import {StrictMode, lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Center} from '@astryxdesign/core/Center';
import {themes, defaultThemeSlug} from '../astryx-themes.js';
import './globals.css';

// The home page is the patient portal; hospital staff sign in at /staff.
// Each side loads only its own code.
const PortalApp = lazy(() => import('./portal/PortalApp'));
const StaffApp = lazy(() => import('./StaffApp'));
const isStaff = /^\/staff(\/|$)/.test(window.location.pathname);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme theme={themes[defaultThemeSlug as keyof typeof themes]}>
      <Suspense
        fallback={
          <Center minHeight="100vh">
            <Spinner label="Loading" />
          </Center>
        }>
        {isStaff ? <StaffApp /> : <PortalApp />}
      </Suspense>
    </Theme>
  </StrictMode>,
);
