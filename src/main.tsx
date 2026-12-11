import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/app/App';
import { createApp } from '@/app/createApp';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('CardScope root element is missing.');

const app = createApp();

createRoot(rootElement).render(
  <StrictMode>
    <App app={app} />
  </StrictMode>,
);
