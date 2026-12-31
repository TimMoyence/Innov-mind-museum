import '../../helpers/test-utils';

import { router } from 'expo-router';

import { openGuestDoor, useGuestDoor } from '@/features/auth/application/guestDoor';
import { goToRegistration } from '@/features/auth/ui/GuestDoorHost';

it('closes the window and opens the registration', () => {
  const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
  openGuestDoor('limit');
  goToRegistration();

  expect(useGuestDoor.getState()).toMatchObject({ reason: null, isRegistering: true });
  expect(push).toHaveBeenCalledWith('/auth');
});
