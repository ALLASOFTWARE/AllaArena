import { useRef, useState } from 'react';

import { isVersionConflict, whatsappError } from '../../utils/whatsapp.js';

// Gravação comum das telas do WhatsApp: um envio por vez, erro à vista e o
// formulário preservado. Em 409 os dados da tela são atualizados antes de liberar.
export default function useGravacao(onReload) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);

  async function run(operation) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    setConflict(false);
    try {
      await operation();
    } catch (failure) {
      if (failure?.status === 409) await onReload();
      setConflict(isVersionConflict(failure));
      setError(whatsappError(failure));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return { busy, error, conflict, run };
}
