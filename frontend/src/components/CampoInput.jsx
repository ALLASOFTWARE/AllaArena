
import React, { useId } from 'react';

export default function CampoInput({
  label,
  error,
  id,
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className="campo-formulario">
      <label htmlFor={inputId}>
        {label}
        {props.required && ' *'}
      </label>

      <input
        {...props}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : undefined}
      />

      {error && (
        <span id={`${inputId}-error`} className="campo-erro">
          {error}
        </span>
      )}
    </div>
  );
}
