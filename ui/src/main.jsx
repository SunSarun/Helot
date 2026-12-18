import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './index.css';
import App from './App.jsx';
import { CrmProvider } from './context/CrmContext';
import { LanguageProvider } from './locales/LanguageProvider';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <CrmProvider>
        <LanguageProvider><App /></LanguageProvider>
      </CrmProvider>
    </BrowserRouter>
  </StrictMode>
);
