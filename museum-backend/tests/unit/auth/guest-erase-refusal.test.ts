import { invalidGuestSession } from '@modules/auth/domain/guest/guest-trial';
import { GuestTrialUseCase } from '@modules/auth/useCase/guest/guestTrial.useCase';

import type { IGuestRepository } from '@modules/auth/domain/guest/guest.repository.interface';
import type { AuthSessionService } from '@modules/auth/useCase/session/authSession.service';

describe('GuestTrialUseCase.eraseVisit', () => {
  const files = { deleteRefs: jest.fn() };
  const useCaseOver = (eraseVisit: IGuestRepository['eraseVisit']) =>
    new GuestTrialUseCase(
      { eraseVisit } as unknown as IGuestRepository,
      {} as unknown as AuthSessionService,
    );

  it('refuse une session qui n’est pas un essai', async () => {
    const eraseVisit = jest.fn().mockResolvedValue(null);

    await expect(useCaseOver(eraseVisit).eraseVisit(8, files)).rejects.toEqual(
      invalidGuestSession(),
    );
    expect(invalidGuestSession()).toMatchObject({
      statusCode: 400,
      code: 'INVALID_GUEST_SESSION',
    });
  });

  it('rend ce qui a été effacé', async () => {
    const erased = { conversations: ['c1'], cachedAnswers: [] };
    const eraseVisit = jest.fn().mockResolvedValue(erased);

    await expect(useCaseOver(eraseVisit).eraseVisit(7, files)).resolves.toBe(erased);
    expect(eraseVisit).toHaveBeenCalledWith(7, files);
  });
});
