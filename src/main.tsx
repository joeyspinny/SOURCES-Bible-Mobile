import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initAutoUpdate } from './utils/autoUpdate';
import './styles/archivalTokens.css';
import './styles/mobile.css';
import './styles/topNav.css';
import './styles/bookOverview.css';
import './styles/guidedTour.css';
import App from './App';

initAutoUpdate();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
