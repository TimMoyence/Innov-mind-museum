import '../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

const expoRouter = require('expo-router');
expoRouter.Stack = { Screen: () => null };

import NotFoundScreen from '@/app/+not-found';

describe('NotFoundScreen', () => {
  it('renders the title', () => {
    render(<NotFoundScreen />);
    expect(screen.getByText('notFound.title')).toBeTruthy();
  });

  it('renders the home button', () => {
    render(<NotFoundScreen />);
    expect(screen.getByText('notFound.button')).toBeTruthy();
  });

  it('has correct accessibility label on button', () => {
    render(<NotFoundScreen />);
    expect(screen.getByLabelText('a11y.notFound.home')).toBeTruthy();
  });

  it('goes home without keeping the missing page behind', () => {
    render(<NotFoundScreen />);
    fireEvent.press(screen.getByLabelText('a11y.notFound.home'));
    expect(expoRouter.router.replace.mock.calls).toEqual([['/']]);
  });
});
