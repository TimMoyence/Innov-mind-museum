import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ConsentField, Field, PublicForm } from '@/components/forms/PublicForm';

const dict = { success: 'Merci', error: 'Réessayez', sending: 'Envoi', submit: 'Envoyer' };
const idle = {
  website: '',
  setWebsite: vi.fn(),
  submitting: false,
  submitted: false,
  failed: false,
};

describe('formulaire public', () => {
  it('un champ relie son erreur, et n’annonce rien sans erreur', () => {
    const field = (error?: string) => (
      <Field id="nom" label="Nom" error={error}>
        {(attributes) => <input {...attributes} />}
      </Field>
    );
    const { rerender } = render(field());
    expect(screen.getByLabelText('Nom')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).toBeNull();

    rerender(field('Obligatoire'));
    expect(screen.getByLabelText('Nom')).toHaveAccessibleDescription('Obligatoire');
    expect(screen.getByLabelText('Nom')).toHaveAttribute('aria-invalid', 'true');
  });

  it('le consentement rend son état et mène à la confidentialité de la langue', () => {
    const onChange = vi.fn();
    render(
      <ConsentField
        id="accord"
        dict={{ fieldConsent: 'J’accepte', consentPrivacyLink: 'Confidentialité' }}
        locale="fr"
        error={undefined}
        checked={false}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('checkbox'));

    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/fr/privacy');
  });

  it('envoie, bloque pendant l’envoi, dit l’échec, puis remercie', () => {
    const onSubmit = vi.fn();
    const form = (state: Partial<typeof idle>) => (
      <PublicForm dict={dict} submission={{ ...idle, ...state }} onSubmit={onSubmit}>
        champs
      </PublicForm>
    );
    const { rerender } = render(form({}));
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
    expect(onSubmit).toHaveBeenCalledOnce();

    rerender(form({ submitting: true }));
    expect(screen.getByRole('button', { name: 'Envoi' })).toBeDisabled();

    rerender(form({ failed: true }));
    expect(screen.getByText('Réessayez')).toBeVisible();

    rerender(form({ submitted: true }));
    expect(screen.getByRole('status')).toHaveTextContent('Merci');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
