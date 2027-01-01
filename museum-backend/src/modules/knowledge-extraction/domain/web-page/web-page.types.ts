export interface ArtworkFacts {
  title: string;
  artist: string | null;
  date: string | null;
  period: string | null;
  technique: string | null;
  dimensions: string | null;
  location: string | null;
  description: string | null;
  context: string | null;
}

export interface MuseumFacts {
  name: string;
  openingHours: string | null;
  admissionFees: string | null;
  currentExhibitions: string | null;
  collections: string | null;
  accessibility: string | null;
}

export interface PageFacts {
  artwork: ArtworkFacts | null;
  museum: MuseumFacts | null;
}

export interface ReadPage extends PageFacts {
  url: string;
  readAt: Date;
}

export interface GradedFact {
  field: string;
  value: string;
  note: number;
  urls: string[];
}
