import '../helpers/test-utils';
import { zodResolver } from '@hookform/resolvers/zod';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';

import { AuthField } from '@/features/auth/ui/AuthField';
import { CredentialFields } from '@/features/auth/ui/CredentialFields';
import { NewPasswordForm } from '@/features/auth/ui/NewPasswordForm';
import {
  AUTH_FORM_DEFAULTS,
  loginFormSchema,
  registerFormSchema,
  type AuthFormValues,
} from '@/features/auth/ui/authFormSchema';
import i18n from '@/shared/i18n/i18n';
import { getErrorMessage } from '@/shared/lib/errors';
import { speakAppLanguage } from '../helpers/real-i18n';

const Login = () => {
  const { control } = useForm<AuthFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: AUTH_FORM_DEFAULTS,
    mode: 'onBlur',
  });
  return <CredentialFields control={control} passwordVariant="password" />;
};

const Registration = () => {
  const { control } = useForm<AuthFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: AUTH_FORM_DEFAULTS,
    mode: 'onBlur',
  });
  return (
    <>
      <CredentialFields control={control} passwordVariant="password-new" />
      <AuthField control={control} name="dateOfBirth" icon="calendar-outline" testID="birth" />
    </>
  );
};

const leave = (testID: string, text: string) => {
  fireEvent.changeText(screen.getByTestId(testID), text);
  fireEvent(screen.getByTestId(testID), 'blur');
};

describe('LIS-5 · les messages du compte parlent la langue de l’app', () => {
  it.each([
    ['email-input', 'ada@', 'Adresse e-mail invalide'],
    ['password-input', 'court', 'Le mot de passe doit contenir entre 8 et 128 caractères'],
    ['birth', '31', 'Date de naissance (JJ/MM/AAAA)'],
  ])('LIS-5 · %s mal rempli', async (testID, text, message) => {
    speakAppLanguage('fr');
    render(<Registration />);
    leave(testID, text);

    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('LIS-5 · connexion, mot de passe vide', async () => {
    speakAppLanguage('fr');
    render(<Login />);
    leave('password-input', '');

    expect(await screen.findByText('Veuillez remplir tous les champs')).toBeTruthy();
  });

  it('LIS-5 · la page de réinitialisation est en allemand', () => {
    speakAppLanguage('de');
    render(<NewPasswordForm copy="reset_password" onSave={jest.fn()} describeError={String} />);

    expect(screen.getByRole('button', { name: 'Passwort zurücksetzen' })).toBeTruthy();
  });

  it.each(['ar', 'de', 'es', 'fr', 'it', 'ja', 'zh'])(
    'LIS-5 · les pages ouvertes par un lien ne sont pas restées en anglais : %s',
    (language) => {
      for (const page of ['verify_email', 'confirm_email_change', 'reset_password']) {
        const english = i18n.getResourceBundle('en', 'translation')[page] as Record<string, string>;
        const texts = i18n.getResourceBundle(language, 'translation')[page] as typeof english;

        expect(Object.keys(english).filter((key) => texts[key] === english[key])).toEqual([]);
      }
    },
  );
});

describe('LIS-6 · un quota atteint se dit', () => {
  it('LIS-6 · le refus nomme la limite du mois', () => {
    speakAppLanguage('fr');

    expect(getErrorMessage({ kind: 'Validation', message: '', code: 'QUOTA_EXCEEDED' })).toBe(
      'Limite mensuelle atteinte',
    );
  });
});
