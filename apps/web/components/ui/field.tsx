import { cn } from "@/lib/utils";

const control =
  "mt-2 w-full rounded-md border border-midnight/20 bg-white px-3 py-3 text-base text-midnight shadow-none outline-none placeholder:text-muted/70 focus-visible:border-midnight";

type FieldProps = {
  label: string;
  name: string;
  error?: string;
  hint?: string;
};

export function TextField({
  label,
  name,
  error,
  hint,
  ...props
}: FieldProps & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = props.id ?? name;
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-midnight">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(control, error && "border-clay")}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-sm font-medium text-clay">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextAreaField({
  label,
  name,
  error,
  ...props
}: FieldProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = props.id ?? name;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-midnight">
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(control, "min-h-36 resize-y", error && "border-clay")}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-sm font-medium text-clay">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  label,
  name,
  error,
  children,
  ...props
}: FieldProps & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = props.id ?? name;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-midnight">
        {label}
      </label>
      <select
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(control, error && "border-clay")}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-sm font-medium text-clay">
          {error}
        </p>
      ) : null}
    </div>
  );
}
