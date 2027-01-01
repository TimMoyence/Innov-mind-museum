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
  `appearance-none rounded-lg border border-primary-400 bg-white bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2016%2016'%20fill='none'%20stroke='%23334155'%20stroke-width='2'%3E%3Cpath%20d='m4%206%204%204%204-4'/%3E%3C/svg%3E")] bg-size-[1rem] bg-position-[right_1rem_center] bg-no-repeat py-2 ps-4 pe-10 text-sm text-text-primary focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200`;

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
