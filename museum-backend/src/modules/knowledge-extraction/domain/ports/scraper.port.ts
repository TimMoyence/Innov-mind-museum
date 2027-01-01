export interface ScrapedPage {
  url: string;
  textContent: string;
}

export interface ScraperPort {
  scrape(url: string, signal?: AbortSignal): Promise<ScrapedPage | null>;
}
