import '../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  THIRD_PARTY_AI_SCOPES,
  type ThirdPartyAiScope,
} from '@/features/chat/domain/consentScopes';
import { AiConsentSheetContent } from '@/features/chat/ui/AiConsentSheetContent';

const OPENAI_TEXT: ThirdPartyAiScope = 'third_party_ai_text_openai';
const onAccept = jest.fn();
const close = jest.fn();

const press = (label: string) => {
  fireEvent.press(screen.getByLabelText(label));
};
const toggle = (scope: ThirdPartyAiScope, value: boolean) => {
  fireEvent(screen.getByTestId(`consent-switch-${scope}`), 'valueChange', value);
};
const chosen = () =>
  THIRD_PARTY_AI_SCOPES.filter(
    (scope) => screen.getByTestId(`consent-switch-${scope}`).props.value === true,
  );
const manage = () => {
  press('consent.manage_choices');
};
const save = () => screen.getByLabelText('consent.save_and_continue');

describe('CON-1 · les choix du consentement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    render(<AiConsentSheetContent close={close} onAccept={onAccept} />);
  });

  it('CON-1 · « Accepter tout » donne tous les accords sauf la position approchée', () => {
    press('consent.accept_all');
    expect(onAccept.mock.calls).toEqual([
      [THIRD_PARTY_AI_SCOPES.filter((scope) => scope !== 'location_coarse_to_llm')],
    ]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('CON-1 · rien n’est coché d’avance, et le texte OpenAI est annoncé obligatoire', () => {
    manage();
    expect(chosen()).toEqual([]);
    expect(screen.getAllByText(/consent\.required_badge/).length).toBe(1);
    expect(screen.getByText('consent.scope_text consent.required_badge')).toBeTruthy();
  });

  it('CON-1 · chaque interrupteur se nomme pour un lecteur d’écran', () => {
    manage();
    const names = THIRD_PARTY_AI_SCOPES.map((scope) => {
      const { props } = screen.getByTestId(`consent-switch-${scope}`);
      return [props.accessibilityRole, typeof props.accessibilityLabel];
    });
    expect(names).toEqual(THIRD_PARTY_AI_SCOPES.map(() => ['switch', 'string']));
  });

  it('CON-1 · une seule position à la fois, précise ou approchée', () => {
    manage();
    toggle('location_to_llm', true);
    expect(chosen()).toEqual(['location_to_llm']);
    toggle('location_coarse_to_llm', true);
    expect(chosen()).toEqual(['location_coarse_to_llm']);
    toggle('location_coarse_to_llm', false);
    expect(chosen()).toEqual([]);
  });

  it('CON-1 · sans le texte OpenAI, rien ne s’enregistre et l’écran dit pourquoi', () => {
    manage();
    toggle('third_party_ai_image_openai', true);
    expect(save()).toBeDisabled();
    expect(screen.getByText('consent.save_required_hint')).toBeTruthy();
    fireEvent.press(save());
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('CON-1 · le texte OpenAI seul coché part seul', () => {
    manage();
    toggle(OPENAI_TEXT, true);
    expect(screen.queryByText('consent.save_required_hint')).toBeNull();
    fireEvent.press(save());
    expect(onAccept.mock.calls).toEqual([[[OPENAI_TEXT]]]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('CON-1 · les choix survivent à un retour au résumé', () => {
    manage();
    toggle(OPENAI_TEXT, true);
    toggle('location_to_llm', true);
    const before = chosen();
    press('consent.back_to_summary');
    expect(screen.getByText('consent.title')).toBeTruthy();
    manage();
    expect(chosen()).toEqual(before);
    expect(before.length).toBe(2);
  });
});
