import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftAddon?: ReactNode;
  rightAddon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, leftAddon, rightAddon, id, className = '', ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-sm font-semibold text-foreground">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftAddon && (
            <span className="pointer-events-none absolute left-3 text-foreground-muted">
              {leftAddon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : helperText ? helperId : undefined}
            className={`min-h-[44px] w-full rounded-md border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:bg-surface-variant disabled:opacity-60 ${
              error
                ? 'border-danger focus:ring-danger'
                : 'border-outline-strong hover:border-foreground-muted'
            } ${leftAddon ? 'pl-10' : ''} ${rightAddon ? 'pr-10' : ''} ${className}`}
            {...props}
          />
          {rightAddon && (
            <span className="absolute right-2 flex items-center">{rightAddon}</span>
          )}
        </div>
        {error ? (
          <p id={errorId} className="text-xs font-medium text-danger" role="alert">
            {error}
          </p>
        ) : (
          helperText && (
            <p id={helperId} className="text-xs text-foreground-muted">
              {helperText}
            </p>
          )
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';
