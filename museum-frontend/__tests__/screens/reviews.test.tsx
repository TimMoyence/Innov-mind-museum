import '../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { makeReview } from '../helpers/factories/review.factories';
import { useChatSessionStore } from '@/features/chat/infrastructure/chatSessionStore';

const mockUseReviews = jest.fn();
jest.mock('@/features/review/application/useReviews', () => ({
  useReviews: () => mockUseReviews(),
}));

jest.mock('@/features/review/ui/ReviewCard', () => {
  const { Text } = require('react-native');
  return {
    ReviewCard: ({ review }: { review: { userName: string } }) => (
      <Text testID="review-card">{review.userName}</Text>
    ),
  };
});

jest.mock('@/features/review/ui/NpsScale', () => {
  const { Pressable, Text } = require('react-native');
  return {
    NpsScale: ({ onChange }: { onChange: (v: number) => void }) => (
      <>
        <Pressable
          testID="nps-scale"
          accessibilityRole="button"
          onPress={() => {
            onChange(9);
          }}
        >
          <Text>nps-scale-mock</Text>
        </Pressable>
        <Pressable
          testID="nps-scale-zero"
          accessibilityRole="button"
          onPress={() => {
            onChange(0);
          }}
        >
          <Text>nps-scale-mock-zero</Text>
        </Pressable>
      </>
    ),
  };
});

import ReviewsScreen from '@/app/(stack)/reviews';

const defaultHookReturn = {
  reviews: [],
  stats: { average: 4.2, count: 15 },
  loading: false,
  error: null,
  hasMore: false,
  submitLoading: false,
  submitError: null,
  loadMore: jest.fn(),
  retry: jest.fn(),
  submitReview: jest.fn().mockResolvedValue(true),
  clearSubmitError: jest.fn(),
};

describe('ReviewsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseReviews.mockReturnValue({ ...defaultHookReturn });
    useChatSessionStore.setState({ sessions: {} });
  });

  it('renders screen title', () => {
    render(<ReviewsScreen />);
    expect(screen.getByText('reviews.title')).toBeTruthy();
  });

  it('renders stats header with average rating and review count', () => {
    render(<ReviewsScreen />);
    expect(screen.getByText('4.2')).toBeTruthy();
    expect(screen.getByText('reviews.reviewCount')).toBeTruthy();
  });

  it('renders review cards in list', () => {
    mockUseReviews.mockReturnValue({
      ...defaultHookReturn,
      reviews: [
        makeReview({
          id: '1',
          userName: 'Alice',
          rating: 5,
          comment: 'Great!',
          createdAt: '2026-01-01',
        }),
        makeReview({
          id: '2',
          userId: 2,
          userName: 'Bob',
          rating: 4,
          comment: 'Good',
          createdAt: '2026-01-02',
        }),
      ],
    });
    render(<ReviewsScreen />);
    const cards = screen.getAllByTestId('review-card');
    expect(cards).toHaveLength(2);
    expect(screen.getByText('Alice')).toBeTruthy();
    expect(screen.getByText('Bob')).toBeTruthy();
  });

  it('renders empty state when no reviews', () => {
    mockUseReviews.mockReturnValue({
      ...defaultHookReturn,
      reviews: [],
      stats: { average: 0, count: 0 },
    });
    render(<ReviewsScreen />);
    expect(screen.getByTestId('reviews-empty-state')).toBeTruthy();
  });

  it('renders write review button', () => {
    render(<ReviewsScreen />);
    expect(screen.getByLabelText('reviews.writeReview')).toBeTruthy();
  });

  it('opens the NPS form (NpsScale, comment, submit) on write review press — no name field', () => {
    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));
    expect(screen.getByTestId('nps-scale')).toBeTruthy();
    expect(screen.getByLabelText('a11y.reviews.comment_input')).toBeTruthy();
    expect(screen.getByLabelText('reviews.submit')).toBeTruthy();
    expect(screen.queryByLabelText('a11y.reviews.name_input')).toBeNull();
  });

  it('AVIS-ERREUR · l’écran affiche le message d’échec que rend le hook, sous le formulaire qui reste ouvert pour réessayer', () => {
    mockUseReviews.mockReturnValue({
      ...defaultHookReturn,
      submitError: 'Review submission failed. Please try again.',
    });
    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));

    expect(screen.getByText('Review submission failed. Please try again.')).toBeTruthy();
    expect(screen.getByLabelText('reviews.submit')).toBeTruthy();
  });

  it('uses NpsScale (not the 5-star StarRating) as the rating input', () => {
    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));
    expect(screen.getByTestId('nps-scale')).toBeTruthy();
    expect(screen.queryByTestId('star-rating')).toBeNull();
  });

  it('TIM-2026-11-08-AVIS-2000 · le commentaire garde 2 000 caractères sur 2 001 saisis', () => {
    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));

    fireEvent.changeText(screen.getByLabelText('a11y.reviews.comment_input'), 'c'.repeat(2001));

    expect(screen.getByLabelText('a11y.reviews.comment_input').props.value).toBe('c'.repeat(2000));
    expect(screen.getByLabelText('a11y.reviews.comment_input').props.maxLength).toBeUndefined();
  });

  it('L1 · un commentaire de 9 caractères ne part pas, 10 caractères partent', () => {
    const submitReview = jest.fn().mockResolvedValue(true);
    mockUseReviews.mockReturnValue({ ...defaultHookReturn, submitReview });
    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));
    fireEvent.press(screen.getByTestId('nps-scale'));

    fireEvent.changeText(screen.getByLabelText('a11y.reviews.comment_input'), 'Too short');
    fireEvent.press(screen.getByLabelText('reviews.submit'));
    expect(submitReview).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('a11y.reviews.comment_input'), 'Just right');
    fireEvent.press(screen.getByLabelText('reviews.submit'));
    expect(submitReview).toHaveBeenCalledTimes(1);
    expect((submitReview.mock.calls[0] as unknown[])[1]).toBe('Just right');
  });

  it('submits with (rating, comment, sessionId) and NO userName arg when a recent session exists', () => {
    const submitReview = jest.fn().mockResolvedValue(true);
    mockUseReviews.mockReturnValue({ ...defaultHookReturn, submitReview });

    const recentId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    const olderId = '00000000-1111-2222-3333-444444444444';
    useChatSessionStore.setState({
      sessions: {
        [olderId]: { messages: [], title: null, museumName: null, updatedAt: 1000 },
        [recentId]: { messages: [], title: null, museumName: null, updatedAt: 9999 },
      },
    });

    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));
    fireEvent.press(screen.getByTestId('nps-scale'));
    fireEvent.changeText(screen.getByLabelText('a11y.reviews.comment_input'), 'Loved the visit');
    fireEvent.press(screen.getByLabelText('reviews.submit'));

    expect(submitReview).toHaveBeenCalledTimes(1);
    const args = submitReview.mock.calls[0] as unknown[];
    expect(args[0]).toBe(9);
    expect(args[1]).toBe('Loved the visit');
    expect(args[2]).toBe(recentId);
    expect(args).not.toContain('');
  });

  it('lets the user submit the lowest detractor score (rating 0) — 0 is NOT a "nothing selected" sentinel', () => {
    const submitReview = jest.fn().mockResolvedValue(true);
    mockUseReviews.mockReturnValue({ ...defaultHookReturn, submitReview });
    useChatSessionStore.setState({ sessions: {} });

    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));
    fireEvent.press(screen.getByTestId('nps-scale-zero'));
    fireEvent.changeText(screen.getByLabelText('a11y.reviews.comment_input'), 'Worst visit ever');

    expect(screen.getByLabelText('reviews.submit').props.accessibilityState?.disabled).toBeFalsy();

    fireEvent.press(screen.getByLabelText('reviews.submit'));

    expect(submitReview).toHaveBeenCalledTimes(1);
    const args = submitReview.mock.calls[0] as unknown[];
    expect(args[0]).toBe(0);
    expect(args[1]).toBe('Worst visit ever');
  });

  it('submits without a sessionId arg when the chat-session store is empty (→ global, Q1)', () => {
    const submitReview = jest.fn().mockResolvedValue(true);
    mockUseReviews.mockReturnValue({ ...defaultHookReturn, submitReview });
    useChatSessionStore.setState({ sessions: {} });

    render(<ReviewsScreen />);
    fireEvent.press(screen.getByLabelText('reviews.writeReview'));
    fireEvent.press(screen.getByTestId('nps-scale'));
    fireEvent.changeText(screen.getByLabelText('a11y.reviews.comment_input'), 'No session here');
    fireEvent.press(screen.getByLabelText('reviews.submit'));

    expect(submitReview).toHaveBeenCalledTimes(1);
    const args = submitReview.mock.calls[0] as unknown[];
    expect(args[0]).toBe(9);
    expect(args[1]).toBe('No session here');
    expect(args[2]).toBeUndefined();
  });

  it('displays the average rating un-capped on a /10 scale (8.4 → 8.4 / 10, no 5-star clamp in the stats header)', () => {
    mockUseReviews.mockReturnValue({
      ...defaultHookReturn,
      stats: { average: 8.4, count: 12 },
    });
    render(<ReviewsScreen />);
    expect(screen.getByText('8.4')).toBeTruthy();
    const out10 =
      screen.queryByText(/8\.4\s*\/\s*10/) ?? screen.queryByText('reviews.averageOutOf10');
    expect(out10).toBeTruthy();
    expect(screen.queryByTestId('star-rating')).toBeNull();
  });

  it('AVIS-SUITE-REFUSEE · une page suivante en échec le dit, garde les avis et propose de réessayer', () => {
    const retry = jest.fn();
    mockUseReviews.mockReturnValue({
      ...defaultHookReturn,
      reviews: [makeReview({ userName: 'Alice' })],
      error: 'Suite indisponible',
      retry,
    });
    render(<ReviewsScreen />);

    expect(screen.queryByText('Suite indisponible')).toBeTruthy();
    expect(screen.getByText('Alice')).toBeTruthy();
    fireEvent.press(screen.getByTestId('error-notice-retry'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders error state when loading fails', () => {
    mockUseReviews.mockReturnValue({
      ...defaultHookReturn,
      error: 'Failed to load reviews',
      reviews: [],
    });
    render(<ReviewsScreen />);
    expect(screen.getByText('Failed to load reviews')).toBeTruthy();
  });
});
