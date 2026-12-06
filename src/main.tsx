import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './tailwind.css';

const rootElement = document.getElementById('root');
if (rootElement === null) throw new Error('ClipLab root element was not found.');

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
