import './test-utils';
import type { ComponentType } from 'react';
import { makeSupportTicketDetail } from './factories/support.factories';
import { renderWithQueryClient } from './data/renderWithQueryClient';

jest.mock('@/features/auth/application/AuthContext', () => ({
  useAuth: jest.fn(() => ({ isAuthenticated: true })),
}));
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: { createSession: jest.fn() },
}));
jest.mock('@/features/museum/infrastructure/museumApi', () => ({
  museumApi: { getEnrichment: jest.fn(() => new Promise(() => undefined)) },
}));
jest.mock('@/features/support/infrastructure/ticketApi', () => ({
  ticketApi: {
    listTickets: jest.fn(),
    createTicket: jest.fn(),
    getTicketDetail: jest.fn(),
    addTicketMessage: jest.fn(),
  },
}));
jest.mock('@/features/settings/application/useRuntimeSettings', () => ({
  useRuntimeSettings: () => ({
    locale: 'en',
    museumMode: true,
    guideLevel: 'beginner',
    isLoading: false,
  }),
}));
jest.mock('@/features/auth/application/useBiometricAuth', () => ({
  useBiometricAuth: () => ({
    isAvailable: false,
    isEnabled: false,
    biometricLabel: '',
    enable: jest.fn(),
    disable: jest.fn(),
    isChecking: false,
  }),
}));
jest.mock('@/features/auth/application/useMe', () => ({
  useMe: () => ({ data: { user: { ttsVoice: null } } }),
}));
jest.mock('@/features/settings/application/useSettingsActions', () => ({
  useSettingsActions: () => ({
    isSigningOut: false,
    isDeletingAccount: false,
    isExporting: false,
    onToggleBiometric: jest.fn(),
    onExportData: jest.fn(),
    onLogout: jest.fn(),
    onDeleteAccount: jest.fn(),
  }),
}));
jest.mock('@/shared/i18n/I18nContext', () => ({
  useI18n: () => ({ language: 'en', setLanguage: jest.fn() }),
}));
jest.mock('@/features/review/application/useReviews', () => ({
  useReviews: () => ({
    reviews: [],
    stats: null,
    loading: false,
    error: null,
    hasMore: false,
    submitLoading: false,
    submitError: null,
    loadMore: jest.fn(),
    submitReview: jest.fn(),
    clearSubmitError: jest.fn(),
  }),
}));
jest.mock('@/features/settings/ui/OfflineMapsSettings', () => ({
  OfflineMapsSettings: () => null,
}));

export const router = jest.requireMock<{
  router: Record<'push' | 'back' | 'replace' | 'canGoBack', jest.Mock>;
}>('expo-router').router;
router.canGoBack = jest.fn(() => true);

export const setParams = (params: Record<string, string>): void => {
  jest.requireMock<Record<string, unknown>>('expo-router').useLocalSearchParams = () => params;
};

export const { useAuth } = jest.requireMock<{ useAuth: jest.Mock }>(
  '@/features/auth/application/AuthContext',
);

const { ticketApi } = jest.requireMock<{
  ticketApi: Record<'listTickets' | 'getTicketDetail', jest.Mock>;
}>('@/features/support/infrastructure/ticketApi');

export const answerSupport = (subject: string): void => {
  ticketApi.listTickets.mockResolvedValue({
    data: [],
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  ticketApi.getTicketDetail.mockResolvedValue({ ticket: makeSupportTicketDetail({ subject }) });
};

export const renderPage = (Page: ComponentType) => renderWithQueryClient(<Page />);
