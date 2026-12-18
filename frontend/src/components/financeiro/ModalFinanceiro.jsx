import React from 'react';
import Modal from '../Modal.jsx';

export default function ModalFinanceiro({ children, label, onClose, locked = false }) {
  return <Modal title={label} onClose={onClose} locked={locked} className="financial-modal">{children}</Modal>;
}
