import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/outfit';
import './styles/index.css';
import App from './app/App';
import { isMac } from './lib/platform';
import { applyTheme, storedTheme } from './lib/theme';

document.documentElement.classList.toggle('mac', isMac);
applyTheme(storedTheme());

createRoot(document.getElementById('root')!).render(<App />);
