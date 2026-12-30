import {createRoot} from 'react-dom/client';
import {initSessionLogger} from './utils/sessionLogger';
import App from './App.tsx';
import './index.css';

initSessionLogger();

createRoot(document.getElementById('root')!).render(<App />);
