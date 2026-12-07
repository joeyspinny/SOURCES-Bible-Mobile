import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initAutoUpdate } from './utils/autoUpdate';
import './styles/mobile.css';
import App from './App';

initAutoUpdate();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
