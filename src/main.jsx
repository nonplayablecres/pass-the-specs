import React from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are bundled so the app works offline
import '@fontsource/archivo/400.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import '@fontsource/archivo/800.css';
import '@fontsource/archivo/900.css';
import '@fontsource/press-start-2p/400.css';
import './styles.css';
import App from './App.jsx';
import { bridge } from './lib/bridge.js';

// Whenever a text box is clicked, make sure the window has the keyboard
// (on Windows the app can lose it after a pop-up, so typing does nothing)
document.addEventListener('mousedown', (e) => {
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) bridge.refocus();
}, true);

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
