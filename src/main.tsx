import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import StudioSettings from './components/StudioSettings';
import AppRecovery from './components/AppRecovery';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><AppRecovery><App /><StudioSettings /></AppRecovery></React.StrictMode>);
