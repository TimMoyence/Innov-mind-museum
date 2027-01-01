import type {
  AudienceChoice,
  GuestBurstDTO,
  KnownNetworkDTO,
  KnownNetworkInput,
  PersonAudience,
} from './audience';

export interface IAudienceRepository {
  find(personId: number): Promise<PersonAudience | null>;

  choose(
    personId: number,
    choice: AudienceChoice | null,
  ): Promise<{ previous: AudienceChoice | null } | null>;
}

export interface IKnownNetworkRepository {
  list(): Promise<KnownNetworkDTO[]>;

  save(input: KnownNetworkInput): Promise<KnownNetworkDTO>;

  remove(id: number): Promise<KnownNetworkInput | null>;

  guestBursts(ip?: string): Promise<GuestBurstDTO[]>;
}
