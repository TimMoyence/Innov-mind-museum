export const THUMBNAIL_WIDTH_PX = 960;
export const CREDIT_TIMEOUT_MS = 1_000;

export interface PhotoCredit {
  photographerName: string;
  license?: string;
  pageUrl?: string;
}

export interface ImageSourcePhoto extends PhotoCredit {
  url: string;
  thumbnailUrl: string;
  caption: string;
  width?: number;
  height?: number;
}

export interface ImageSourceClient {
  searchPhotos(query: string, perPage?: number): Promise<ImageSourcePhoto[]>;
  findCredit?(url: string): Promise<PhotoCredit>;
}
