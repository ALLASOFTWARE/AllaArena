import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, children, onClose, busy = false, locked = false, size = 'medium', footer, className = '' }) {
  const ref = useRef(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    return () => {
      if (node.open) node.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={ref} className={`app-modal app-modal--${size} ${className}`} aria-labelledby={titleId} aria-busy={busy}
    onCancel={event => { event.preventDefault(); if (!busy && !locked) close.current?.(); }}>
    <div className="app-modal__header"><h2 id={titleId}>{title}</h2><button type="button" className="secondary app-modal__close" aria-label="Fechar" disabled={busy || locked} onClick={() => close.current?.()}><X size={20}/></button></div>
    <div className="app-modal__body">{children}</div>
    {footer && <div className="app-modal__footer">{footer}</div>}
  </dialog>;
}
