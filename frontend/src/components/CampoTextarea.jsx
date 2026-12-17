
import React, { useId } from 'react';

export default function CampoTextarea({
  label,
  error,
  rows = 4,
  id,
  ...props
}) {
  const generatedId = useId();
  const textareaId = id || generatedId;

  return (
    <div className="campo-formulario">
      <label htmlFor={textareaId}>
        {label}
        {props.required && ' *'}
      </label>

      <textarea
        {...props}
        id={textareaId}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error ? `${textareaId}-error` : undefined
        }
      />

      {error && (
        <span
          id={`${textareaId}-error`}
          className="campo-erro"
        >
          {error}
        </span>
      )}
    </div>
  );
}
