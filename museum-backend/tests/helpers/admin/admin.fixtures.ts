import type { AdminUserDTO } from '@modules/admin/domain/admin/admin.types';
import type { AdminPersonDTO } from '@modules/admin/domain/people/people';
import type { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import type { MessageReport } from '@modules/chat/domain/message/messageReport.entity';
import type { AuditLog } from '@shared/audit/auditLog.entity';

export const makeReport = (overrides: Partial<MessageReport> = {}): MessageReport =>
  ({
    id: 'report-001',
    messageId: 'msg-001',
    userId: 1,
    reason: 'offensive',
    comment: null,
    status: 'pending',
    reviewedBy: null,
    reviewedAt: null,
    reviewerNotes: null,
    createdAt: new Date('2025-06-01'),
    message: {
      id: 'msg-001',
      text: 'Bad content',
      role: 'assistant',
      sessionId: 'session-001',
    } as ChatMessage,
    ...overrides,
  }) as MessageReport;

export const makeAuditLog = (overrides: Partial<AuditLog> = {}): AuditLog =>
  ({
    id: 'log-001',
    action: 'USER_LOGIN',
    actorType: 'user',
    actorId: 1,
    targetType: null,
    targetId: null,
    metadata: null,
    ip: '127.0.0.1',
    requestId: null,
    createdAt: new Date('2025-06-01'),
    ...overrides,
  }) as AuditLog;

export const makeAdminPersonDTO = (overrides: Partial<AdminPersonDTO> = {}): AdminPersonDTO => ({
  id: 1,
  email: 'user1@example.com',
  firstname: 'Test',
  lastname: 'User',
  role: 'visitor',
  museumId: null,
  emailVerified: true,
  suspended: false,
  tier: 'free',
  guest: false,
  audience: { audience: 'visitor', reason: { kind: 'no_sign', network: null } },
  questions: 0,
  lastActivityAt: '2025-01-01T00:00:00.000Z',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  ...overrides,
});

export const makeAdminUserDTO = (overrides: Partial<AdminUserDTO> = {}): AdminUserDTO => ({
  id: 1,
  email: 'user1@example.com',
  firstname: 'Test',
  lastname: 'User',
  role: 'visitor',
  museumId: null,
  emailVerified: true,
  suspended: false,
  deletedAt: null,
  tier: 'free',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  ...overrides,
});
