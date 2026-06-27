import { useMemo } from 'react';

interface RadioOption {
  value: string;
  label: string;
}

interface RadioGroupProps {
  name: string;
  options: RadioOption[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  orientation?: 'horizontal' | 'vertical';
}

export function RadioGroup({ name, options, value, onChange, label, error, orientation = 'horizontal' }: RadioGroupProps) {
  const selectedLabel = useMemo(() => {
    return options.find((o) => o.value === value)?.label || '';
  }, [options, value]);

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</span>
      )}
      <div
        className={`flex ${orientation === 'horizontal' ? 'flex-row gap-4' : 'flex-col gap-2'}`}
        role="radiogroup"
        aria-label={label || name}
        data-announce={label ? `${label}, ${selectedLabel} selected` : undefined}
      >
        {options.map((opt) => (
          <label
            key={opt.value}
            className="flex items-center gap-2 cursor-pointer text-sm text-[var(--color-text-primary)]"
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              className="accent-[var(--color-accent)] w-4 h-4"
              data-announce={`${label ? label + ', ' : ''}${opt.label}${value === opt.value ? ', selected' : ''}`}
            />
            {opt.label}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--color-danger)]">{error}</p>
      )}
    </div>
  );
}
