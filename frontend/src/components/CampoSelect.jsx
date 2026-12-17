
import React, { useId } from 'react';

export default function CampoSelect({
  label,
  options = [],
  placeholder = 'Selecione',
  error,
  id,
  ...props
}) {
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <div className="campo-formulario">
      <label htmlFor={selectId}>
        {label}
        {props.required && ' *'}
      </label>

      <select
        {...props}
        id={selectId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${selectId}-error` : undefined}
      >
        {placeholder && (
          <option value="">{placeholder}</option>
        )}

        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>

      {error && (
        <span id={`${selectId}-error`} className="campo-erro">
          {error}
        </span>
      )}
    </div>
  );
}
