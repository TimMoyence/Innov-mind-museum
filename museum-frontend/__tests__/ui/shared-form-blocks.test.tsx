import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';

import '../helpers/test-utils';
import { CredentialFields } from '@/features/auth/ui/CredentialFields';
import { NewPasswordForm } from '@/features/auth/ui/NewPasswordForm';
import type { AuthFormValues } from '@/features/auth/ui/authFormSchema';
import { AiConsentSheetContent } from '@/features/chat/ui/AiConsentSheetContent';

const Credentials = ({ variant }: { variant: 'password' | 'password-new' }) => {
  const { control } = useForm<AuthFormValues>({ defaultValues: { email: '', password: '' } });
  return <CredentialFields control={control} passwordVariant={variant} />;
};

describe('CredentialFields', () => {
  it.each([
    ['password', 'current-password'],
    ['password-new', 'new-password'],
  ] as const)('asks the phone for the right kind of password: %s', (variant, autoComplete) => {
    render(<Credentials variant={variant} />);

    expect(screen.getByTestId('email-input').props.autoComplete).toBe('email');
    expect(screen.getByTestId('password-input').props.autoComplete).toBe(autoComplete);
  });
});

describe('NewPasswordForm', () => {
  it('saves the confirmed password once', async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<NewPasswordForm copy="reset_password" onSave={onSave} describeError={String} />);

    fireEvent.changeText(screen.getByTestId('reset-password-new'), 'un-long-secret');
    fireEvent.changeText(screen.getByTestId('reset-password-confirm'), 'un-long-secret');
    fireEvent.press(screen.getByTestId('reset-password-submit'));

    await waitFor(() => {
      expect(onSave.mock.calls).toEqual([['un-long-secret']]);
    });
  });
});

describe('AiConsentSheetContent', () => {
  it('sends the consents in the order of the list, whatever the order of the taps', () => {
    const onAccept = jest.fn();
    render(<AiConsentSheetContent close={jest.fn()} onAccept={onAccept} />);
    fireEvent.press(screen.getByText('consent.manage_choices'));
    for (const scope of ['third_party_ai_image_openai', 'third_party_ai_text_openai']) {
      fireEvent(screen.getByTestId(`consent-switch-${scope}`), 'valueChange', true);
    }
    fireEvent.press(screen.getByText('consent.save_and_continue'));

    expect(onAccept).toHaveBeenCalledWith([
      'third_party_ai_text_openai',
      'third_party_ai_image_openai',
    ]);
  });
});
