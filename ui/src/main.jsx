import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './index.css';
import App from './App.jsx';
import { CrmProvider } from './context/CrmContext';
import { LanguageProvider } from './locales/LanguageProvider';
import { loadLanguage, preferredLanguage } from './locales/language';

// The expected language arrives before the first paint, so a translated page never opens in English.
loadLanguage(preferredLanguage()).then(() => createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <CrmProvider>
        <LanguageProvider><App /></LanguageProvider>
      </CrmProvider>
    </BrowserRouter>
  </StrictMode>
));
