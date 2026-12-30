import icons from './icones.json';

export type IconName = keyof typeof icons;

export default function Icone({ name, size }: { name: IconName; size: number }) {
  return (
    <svg
      viewBox="0 6 512 512"
      aria-hidden="true"
      className="icone"
      style={{ width: `calc(${String(size)} * var(--pt))` }}
    >
      <path d={icons[name]} />
    </svg>
  );
}
