import type { User } from '@modules/auth/domain/user/user.entity';

export interface IGuestRepository {
  open(openedAt: Date): Promise<User>;
  takeQuestion(guestId: number): Promise<boolean>;
  returnQuestion(guestId: number): Promise<void>;
  claim(guestId: number, accountId: number): Promise<string[]>;
}
