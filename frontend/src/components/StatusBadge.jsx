
import React from 'react';

const statuses = {
  ACTIVE: {
    label: 'Ativo',
    variant: 'success',
  },
  INACTIVE: {
    label: 'Inativo',
    variant: 'neutral',
  },
  TRIAL: {
    label: 'Em teste',
    variant: 'info',
  },
  PARTIAL: { label: 'Pagamento parcial', variant: 'warning' },
  PAID: { label: 'Quitada', variant: 'success' },
  PENDING: { label: 'Pendente', variant: 'info' },
  OVERDUE: {
    label: 'Vencido',
    variant: 'warning',
  },
  SUSPENDED: {
    label: 'Suspenso',
    variant: 'danger',
  },
  CANCELED: {
    label: 'Cancelado',
    variant: 'danger',
  },
};

export default function StatusBadge({
  status,
  label,
}) {
  const normalizedStatus =
    typeof status === 'boolean'
      ? status
        ? 'ACTIVE'
        : 'INACTIVE'
      : String(status || '').toUpperCase();

  const config = statuses[normalizedStatus] || {
    label: normalizedStatus || 'Não informado',
    variant: 'neutral',
  };

  return (
    <span
      className={`status-badge status-badge--${config.variant}`}
    >
      {label || config.label}
    </span>
  );
}
