import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './responsive.css';
import './refinements.css';
import './about-typography.css';
import './typography.css';
import './art-direction.css';
import './menu-editorial.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

