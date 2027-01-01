export interface ArtworkNames {
  titles: string[];
  artists: string[];
}

export interface WorkNamesPort {
  ofArtwork(title: string, artist: string): Promise<ArtworkNames>;
  ofMuseum(name: string): Promise<string[]>;
}
