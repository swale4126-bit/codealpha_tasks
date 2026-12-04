import { useId } from 'react';

const BASE_INPUT_CLASSES =
  'w-full rounded-xl border bg-white text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-slate-500';

function getStateBorder(error) {
  return error
    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
    : 'border-stone-300 focus:border-brand-500 focus:ring-brand-500/20';
}

export function FormField({
  label,
  htmlFor,
  required = false,
  error,
  hint,
  className = '',
  children,
}) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-semibold text-slate-700">
          {label}
          {required && (
            <span className="ml-0.5 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1 text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({
  id,
  label,
  required = false,
  error,
  hint,
  leftIcon,
  rightElement,
  className = '',
  inputClassName = '',
  ...props
}) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <FormField
      label={label}
      htmlFor={fieldId}
      required={required}
      error={error}
      hint={hint}
      className={className}
    >
      <div className={`relative ${label ? 'mt-1.5' : ''}`}>
        {leftIcon && (
          <div className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400">
            {leftIcon}
          </div>
        )}
        <input
          id={fieldId}
          required={required}
          aria-invalid={Boolean(error)}
          className={`${BASE_INPUT_CLASSES} h-10 ${getStateBorder(error)} ${
            leftIcon ? 'pl-9' : 'px-3.5'
          } ${rightElement ? 'pr-10' : 'pr-3.5'} ${inputClassName}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute top-1/2 right-2.5 -translate-y-1/2">{rightElement}</div>
        )}
      </div>
    </FormField>
  );
}

export function Select({
  id,
  label,
  required = false,
  error,
  hint,
  className = '',
  selectClassName = '',
  children,
  ...props
}) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <FormField
      label={label}
      htmlFor={fieldId}
      required={required}
      error={error}
      hint={hint}
      className={className}
    >
      <select
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        className={`${label ? 'mt-1.5 ' : ''}${BASE_INPUT_CLASSES} h-10 py-0 leading-normal px-3 ${getStateBorder(
          error
        )} ${selectClassName}`}
        {...props}
      >
        {children}
      </select>
    </FormField>
  );
}

export function Textarea({
  id,
  label,
  required = false,
  error,
  hint,
  className = '',
  textareaClassName = '',
  rows = 3,
  ...props
}) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <FormField
      label={label}
      htmlFor={fieldId}
      required={required}
      error={error}
      hint={hint}
      className={className}
    >
      <textarea
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        className={`${label ? 'mt-1.5 ' : ''}${BASE_INPUT_CLASSES} p-3 ${getStateBorder(
          error
        )} ${textareaClassName}`}
        {...props}
      />
    </FormField>
  );
}
