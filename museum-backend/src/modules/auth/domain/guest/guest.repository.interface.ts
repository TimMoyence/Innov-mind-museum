import type { User } from '@modules/auth/domain/user/user.entity';

export interface FileEraser {
  deleteRefs(refs: string[]): Promise<{ failed: unknown[]; skipped: unknown[] }>;
}

export interface ErasedVisit {
  conversations: string[];
  cachedAnswers: string[];
  answers: string[];
}

export interface IGuestRepository {
  open(openedAt: Date): Promise<User>;
  takeQuestion(guestId: number): Promise<boolean>;
  returnQuestion(guestId: number): Promise<void>;
  claim(guestId: number, accountId: number): Promise<string[]>;
  eraseVisit(guestId: number, files: FileEraser): Promise<ErasedVisit | null>;
  erase(guestId: number, files: FileEraser): Promise<ErasedVisit | null>;
}
