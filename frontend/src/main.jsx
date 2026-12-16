import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

function App() {
  const [status, setStatus] = useState('Ainda não verificada');
  async function checkApi() {
    setStatus('Verificando…');
    try {
      const base = import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000';
      const response = await fetch(`${base}/health`);
      const result = await response.json();
      setStatus(response.ok && result.status === 'ok' ? 'Conexão com a API confirmada.' : 'API indisponível.');
    } catch { setStatus('Não foi possível conectar à API.'); }
  }
  return <main><h1>Alla Arena</h1><p>Fundação técnica em preparação.</p><button onClick={checkApi}>Verificar conexão com a API</button><p role="status">{status}</p></main>;
}

createRoot(document.getElementById('root')).render(<App />);
