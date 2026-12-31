import { invalidGuestSession } from '@modules/auth/domain/guest/guest-trial';
import { AppError } from '@shared/errors/app.error';
import { countNetworkToday } from '@shared/rate-limit/daily-count';

import type {
  ErasedVisit,
  FileEraser,
  IGuestRepository,
} from '@modules/auth/domain/guest/guest.repository.interface';
import type {
  AuthSessionResponse,
  AuthSessionService,
} from '@modules/auth/useCase/session/authSession.service';

const TRIALS_PER_NETWORK = 60;

export const guestTrialFull = (): AppError =>
  new AppError({
    message: 'The trial is full for today',
    statusCode: 403,
    code: 'GUEST_TRIAL_FULL',
  });

export class GuestTrialUseCase {
  constructor(
    private readonly guests: IGuestRepository,
    private readonly sessions: AuthSessionService,
  ) {}

  async open(ip: string): Promise<AuthSessionResponse> {
    const opened = await countNetworkToday('guest-trial', ip);
    if (opened === null || opened > TRIALS_PER_NETWORK) throw guestTrialFull();
    const openedAt = new Date();
    return await this.sessions.openGuestSession(await this.guests.open(openedAt), openedAt);
  }

  async claim(accountId: number, refreshToken: string): Promise<string[]> {
    const guestId = await this.sessions.findGuestId(refreshToken);
    return guestId === null ? [] : await this.guests.claim(guestId, accountId);
  }

  async eraseVisit(userId: number, files: FileEraser): Promise<ErasedVisit> {
    const erased = await this.guests.eraseVisit(userId, files);
    if (!erased) throw invalidGuestSession();
    return erased;
  }
}
