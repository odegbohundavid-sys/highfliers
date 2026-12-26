import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}

export function FormField({
  id,
  label,
  hint,
  error,
  required,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-hf-black"
      >
        {label}
        {required ? (
          <span className="ml-1 text-hf-blue" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-status-red">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-neutral-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const baseFieldClass =
  "w-full rounded-xl border border-hf-border bg-hf-white px-3.5 py-2.5 text-sm text-hf-black placeholder:text-neutral-500 transition-colors focus:border-hf-blue focus:outline-2 focus:outline-offset-0 focus:outline-hf-blue disabled:bg-hf-grey disabled:cursor-not-allowed";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ hasError, className = "", ...props }: InputProps) {
  return (
    <input
      aria-invalid={hasError || undefined}
      className={`min-h-[44px] ${baseFieldClass} ${
        hasError ? "border-status-red focus:border-status-red focus:outline-status-red" : ""
      } ${className}`}
      {...props}
    />
  );
}

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export function Textarea({
  hasError,
  className = "",
  rows = 4,
  ...props
}: TextareaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={hasError || undefined}
      className={`${baseFieldClass} ${
        hasError ? "border-status-red focus:border-status-red focus:outline-status-red" : ""
      } ${className}`}
      {...props}
    />
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export function Select({
  hasError,
  className = "",
  children,
  ...props
}: SelectProps) {
  return (
    <select
      aria-invalid={hasError || undefined}
      className={`min-h-[44px] ${baseFieldClass} ${
        hasError ? "border-status-red focus:border-status-red focus:outline-status-red" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
