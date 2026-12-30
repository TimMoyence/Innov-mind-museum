import { render, screen } from '@testing-library/react-native';

const mockWindow = jest.fn();
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow(),
}));

import { BrandMark } from '@/shared/ui/BrandMark';

describe('BrandMark', () => {
  it.each([
    [320, 64],
    [400, 72],
    [1024, 80],
  ])('on a %d px wide screen, the logo is a %d px square', (width, size) => {
    mockWindow.mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 });
    render(<BrandMark />);

    expect(screen.getByLabelText('Musaium logo')).toHaveStyle({ width: size, height: size });
  });
});
