import { createRoot } from 'react-dom/client';
import { App } from './interface/App';
import './interface/estilo.css';

createRoot(document.getElementById('raiz')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { /* sem uso offline neste navegador */ });
