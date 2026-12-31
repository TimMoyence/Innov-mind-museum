import { type ComponentProps, type KeyboardEvent, useRef, useState } from 'react';

interface ChoiceListProps<Value extends string> extends Pick<
  ComponentProps<'button'>,
  'id' | 'aria-invalid' | 'aria-describedby' | 'className'
> {
  id: string;
  'aria-required'?: true;
  options: Record<Value, string>;
  placeholder: string;
  value: Value | '';
  onChange: (value: Value) => void;
}

const targetOf = (key: string, active: number, labels: readonly string[]): number | undefined => {
  const last = labels.length - 1;
  const targets: Record<string, number> = {
    ArrowDown: Math.min(active + 1, last),
    ArrowUp: Math.max(active - 1, 0),
    Home: 0,
    End: last,
  };
  if (key.length > 1) return targets[key];
  const typed = labels.findIndex((label) => label.toLowerCase().startsWith(key.toLowerCase()));
  return typed < 0 ? undefined : typed;
};

export function ChoiceList<Value extends string>({
  options,
  placeholder,
  value,
  onChange,
  id,
  'aria-required': required,
  'aria-invalid': invalid,
  'aria-describedby': description,
  className,
}: ChoiceListProps<Value>) {
  const values = Object.keys(options) as Value[];
  const [active, setActive] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const open = active !== null;
  const optionId = (index: number) => `${id}-choix-${String(index)}`;

  const show = () => {
    setActive(Math.max(0, value ? values.indexOf(value) : 0));
  };
  const close = () => {
    setActive(null);
  };
  const choose = (index: number) => {
    const picked = values[index];
    if (picked) onChange(picked);
    close();
  };

  const move = (event: KeyboardEvent) => {
    const { key } = event;
    if (key === 'Tab') {
      if (active !== null) choose(active);
      return;
    }
    if (key === 'Escape') {
      if (open) event.preventDefault();
      close();
      return;
    }
    if (active === null) {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) return;
      event.preventDefault();
      show();
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      choose(active);
      return;
    }
    const labels = values.map((one) => options[one]);
    const target = targetOf(key, active, labels);
    if (target === undefined) return;
    event.preventDefault();
    setActive(target);
  };

  return (
    <div
      ref={root}
      className="relative"
      onBlur={({ relatedTarget }) => {
        if (!root.current?.contains(relatedTarget)) close();
      }}
    >
      <button
        type="button"
        role="combobox"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-liste`}
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-required={required}
        aria-invalid={invalid}
        aria-describedby={description}
        className={`${className ?? ''} choix`}
        onClick={({ currentTarget }) => {
          currentTarget.focus();
          if (open) close();
          else show();
        }}
        onKeyDown={move}
      >
        <span className={value ? undefined : 'text-text-secondary'}>
          {value ? options[value] : placeholder}
        </span>
      </button>
      <div role="listbox" id={`${id}-liste`} aria-labelledby={id} hidden={!open} className="liste">
        {values.map((one, index) => (
          <div
            key={one}
            id={optionId(index)}
            role="option"
            tabIndex={-1}
            aria-selected={one === value}
            data-active={index === active}
            onPointerMove={() => {
              setActive(index);
            }}
            onPointerDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              choose(index);
            }}
            onKeyDown={move}
          >
            {options[one]}
          </div>
        ))}
      </div>
    </div>
  );
}
