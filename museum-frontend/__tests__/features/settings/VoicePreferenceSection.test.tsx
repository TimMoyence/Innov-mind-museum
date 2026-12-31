import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import '../../helpers/test-utils';
import { renderWithQueryClient } from '@/__tests__/helpers/data/renderWithQueryClient';
import { VoicePreferenceSection } from '@/features/settings/ui/VoicePreferenceSection';

const mockUpdateTtsVoice = jest.fn();

jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: {
    updateTtsVoice: (...args: unknown[]) => mockUpdateTtsVoice(...args),
  },
}));

describe('VoicePreferenceSection (Spec C T2.9)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateTtsVoice.mockResolvedValue({ ttsVoice: null });
  });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('renders 7 rows (default + 6 voices)', () => {
    const { getAllByRole } = renderWithQueryClient(<VoicePreferenceSection currentVoice={null} />);
    const rows = getAllByRole('button');
    expect(rows).toHaveLength(7);
  });

  it('marks the Default row as selected when currentVoice is null', () => {
    const { getByLabelText } = renderWithQueryClient(
      <VoicePreferenceSection currentVoice={null} />,
    );
    const defaultRow = getByLabelText('settings.voice.useDefault');
    expect(defaultRow.props.accessibilityState.selected).toBe(true);
  });

  it('marks the matching voice row as selected when currentVoice is set', () => {
    const { getByLabelText } = renderWithQueryClient(
      <VoicePreferenceSection currentVoice="echo" />,
    );
    expect(getByLabelText('Echo').props.accessibilityState.selected).toBe(true);
    expect(getByLabelText('settings.voice.useDefault').props.accessibilityState.selected).toBe(
      false,
    );
    expect(getByLabelText('Alloy').props.accessibilityState.selected).toBe(false);
  });

  it('selecting a voice fires the mutation with that voice', async () => {
    mockUpdateTtsVoice.mockResolvedValueOnce({ ttsVoice: 'echo' });
    const { getByLabelText } = renderWithQueryClient(
      <VoicePreferenceSection currentVoice={null} />,
    );
    fireEvent.press(getByLabelText('Echo'));
    await waitFor(() => {
      expect(mockUpdateTtsVoice).toHaveBeenCalledWith('echo');
    });
  });

  it('selecting Default fires the mutation with null', async () => {
    mockUpdateTtsVoice.mockResolvedValueOnce({ ttsVoice: null });
    const { getByLabelText } = renderWithQueryClient(
      <VoicePreferenceSection currentVoice="echo" />,
    );
    fireEvent.press(getByLabelText('settings.voice.useDefault'));
    await waitFor(() => {
      expect(mockUpdateTtsVoice).toHaveBeenCalledWith(null);
    });
  });

  it('shows the chosen voice from the press, before the server answers', async () => {
    mockUpdateTtsVoice.mockReturnValue(new Promise(() => undefined));
    const { getByLabelText } = renderWithQueryClient(
      <VoicePreferenceSection currentVoice={null} />,
    );
    fireEvent.press(getByLabelText('Echo'));
    await waitFor(() => {
      expect(getByLabelText('Echo')).toBeSelected();
    });
    expect(getByLabelText('settings.voice.useDefault')).not.toBeSelected();
  });

  it('sends two quick choices one after the other, so the last one stays', async () => {
    const answers: (() => void)[] = [];
    mockUpdateTtsVoice.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          answers.push(resolve);
        }),
    );
    const { getByLabelText } = renderWithQueryClient(
      <VoicePreferenceSection currentVoice={null} />,
    );
    fireEvent.press(getByLabelText('Echo'));
    fireEvent.press(getByLabelText('Nova'));
    await waitFor(() => {
      expect(getByLabelText('Nova')).toBeSelected();
    });
    expect(mockUpdateTtsVoice.mock.calls).toEqual([['echo']]);

    act(() => answers[0]?.());
    await waitFor(() => {
      expect(mockUpdateTtsVoice.mock.calls).toEqual([['echo'], ['nova']]);
    });
  });

  it('offline, names the refusal and gives the former voice back', async () => {
    onlineManager.setOnline(false);
    mockUpdateTtsVoice.mockRejectedValue(new Error('Network Error'));
    const { getByLabelText, findByText } = renderWithQueryClient(
      <VoicePreferenceSection currentVoice={null} />,
    );
    fireEvent.press(getByLabelText('Echo'));

    expect(await findByText('preferences.save_failed')).toBeTruthy();
    expect(getByLabelText('settings.voice.useDefault')).toBeSelected();
  });

  it('announces its title as a heading', () => {
    const { getByRole } = renderWithQueryClient(<VoicePreferenceSection currentVoice={null} />);
    expect(getByRole('header', { name: 'settings.voice.sectionTitle' })).toBeTruthy();
  });
});
