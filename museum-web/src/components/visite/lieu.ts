import type { Stop } from './arrets';

export const placeOf = ({
  museum: { name, city },
}: {
  museum: Pick<Stop['museum'], 'name' | 'city'>;
}): string => (name.includes(city) ? name : `${name}, ${city}`);
