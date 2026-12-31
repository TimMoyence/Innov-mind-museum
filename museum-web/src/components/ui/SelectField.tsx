interface SelectFieldProps<T extends string> {
  id?: string;
  label?: string;
  value: T | '';
  options: readonly T[];
  labelOf?: (option: T) => string;
  className?: string;
}

interface ChoiceProps<T extends string> extends SelectFieldProps<T> {
  onChange: (value: T) => void;
}

interface FilterProps<T extends string> extends SelectFieldProps<T> {
  allLabel: string;
  onChange: (value: T | '') => void;
}

const SELECT_CLASSES =
  'rounded-lg border border-primary-200 bg-white px-4 py-2 text-sm text-text-primary focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200';

export function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  labelOf = (option) => option,
  className,
  onChange,
  ...filter
}: ChoiceProps<T> | FilterProps<T>) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(event) => {
        onChange(event.target.value as T);
      }}
      className={[className, SELECT_CLASSES].filter(Boolean).join(' ')}
    >
      {'allLabel' in filter && <option value="">{filter.allLabel}</option>}
      {options.map((option) => (
        <option key={option} value={option}>
          {labelOf(option)}
        </option>
      ))}
    </select>
  );
}
