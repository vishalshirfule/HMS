import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {themes, defaultThemeSlug} from '../astryx-themes.js';
import './globals.css';
import {StoreProvider} from './store';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme theme={themes[defaultThemeSlug as keyof typeof themes]}>
      <StoreProvider>
        <App />
      </StoreProvider>
    </Theme>
  </StrictMode>,
);
