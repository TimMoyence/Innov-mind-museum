import React from 'react';
import { render } from '@testing-library/react-native';

import '../../helpers/test-utils';
import { OnboardingSlide } from '@/features/onboarding/ui/OnboardingSlide';

const cases = [
  {
    name: 'greeting',
    titleKey: 'onboarding.v2.greeting.title',
    descriptionKey: 'onboarding.v2.greeting.description',
  },
  {
    name: 'museumMode',
    titleKey: 'onboarding.v2.museumMode.title',
    descriptionKey: 'onboarding.v2.museumMode.description',
  },
  {
    name: 'cameraIntent',
    titleKey: 'onboarding.v2.cameraIntent.title',
    descriptionKey: 'onboarding.v2.cameraIntent.description',
  },
  {
    name: 'walkIntent',
    titleKey: 'onboarding.v2.walkIntent.title',
    descriptionKey: 'onboarding.v2.walkIntent.description',
  },
] as const;

describe.each(cases)('Onboarding slide — $name', ({ name, titleKey, descriptionKey }) => {
  it('surfaces its localized title key as a screen-reader header', () => {
    const { getByText } = render(<OnboardingSlide name={name} />);
    const title = getByText(titleKey);
    expect(title).toBeTruthy();
    const titleProps = (title as unknown as { props: { accessibilityRole?: string } }).props;
    expect(titleProps.accessibilityRole).toBe('header');
  });

  it('surfaces its localized description key', () => {
    const { getByText } = render(<OnboardingSlide name={name} />);
    expect(getByText(descriptionKey)).toBeTruthy();
  });

  it('says that answers come from an AI on the greeting page only', () => {
    const { queryAllByText } = render(<OnboardingSlide name={name} />);
    expect(queryAllByText('ai_disclosure.onboarding_toast')).toHaveLength(
      name === 'greeting' ? 1 : 0,
    );
  });
});
