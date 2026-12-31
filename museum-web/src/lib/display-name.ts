export interface NamedAccount {
  firstname?: string | null;
  lastname?: string | null;
  email: string;
}

export const displayName = ({ firstname, lastname, email }: NamedAccount): string =>
  [firstname, lastname].filter(Boolean).join(' ') || email;
