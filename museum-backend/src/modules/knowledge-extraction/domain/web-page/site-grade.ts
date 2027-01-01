const CHILDREN = [
  '1jour1actu.com',
  'dkfindout.com',
  'ducksters.com',
  'kiddle.co',
  'kids.britannica.com',
  'klexikon.zum.de',
  'natgeokids.com',
  'vikidia.org',
  'wikimini.org',
];

const MUSEUMS = [
  'museum',
  'artic.edu',
  'belvedere.at',
  'britishmuseum.org',
  'capc-bordeaux.fr',
  'carnavalet.paris.fr',
  'centrepompidou.fr',
  'chateauversailles.fr',
  'clevelandart.org',
  'dpm.org.cn',
  'getty.edu',
  'guggenheim-bilbao.eus',
  'guggenheim.org',
  'hamburger-kunsthalle.de',
  'hermitagemuseum.org',
  'khm.at',
  'krollermuller.nl',
  'louvre.fr',
  'mauritshuis.nl',
  'mba-lyon.fr',
  'metmuseum.org',
  'mfa.org',
  'moma.org',
  'munchmuseet.no',
  'musba-bordeaux.fr',
  'musee-aquitaine-bordeaux.fr',
  'musee-armee.fr',
  'musee-orangerie.fr',
  'musee-orsay.fr',
  'musee-rodin.fr',
  'museicapitolini.org',
  'museivaticani.va',
  'museodelprado.es',
  'museoreinasofia.es',
  'museothyssen.org',
  'nationalgalleries.org',
  'nationalgallery.org.uk',
  'nationalmuseum.se',
  'nga.gov',
  'parismuseescollections.paris.fr',
  'petitpalais.paris.fr',
  'philamuseum.org',
  'pinakothek.de',
  'quaibranly.fr',
  'rijksmuseum.nl',
  'staedelmuseum.de',
  'tate.org.uk',
  'tnm.jp',
  'uffizi.it',
  'vam.ac.uk',
  'vangoghmuseum.nl',
];

const REFERENCES = [
  'artsandculture.google.com',
  'bnf.fr',
  'britannica.com',
  'culture.gouv.fr',
  'histoire-image.org',
  'larousse.fr',
  'monuments-nationaux.fr',
  'smarthistory.org',
  'treccani.it',
  'unesco.org',
  'universalis.fr',
  'wikipedia.org',
];

const siteAmong = (host: string, sites: readonly string[]): string | undefined =>
  sites.find((site) => host === site || host.endsWith(`.${site}`));

const hostOf = (url: string): string => (URL.canParse(url) ? new URL(url).hostname : '');

export const museumSite = (url: string): string | undefined => siteAmong(hostOf(url), MUSEUMS);

export const MUSEUM_NOTE = 90;
const REFERENCE_NOTE = 75;
const OTHER_NOTE = 40;
const CHILDREN_NOTE = 20;

export const siteNote = (url: string): number => {
  const host = hostOf(url);
  if (siteAmong(host, CHILDREN)) return CHILDREN_NOTE;
  if (museumSite(url)) return MUSEUM_NOTE;
  if (siteAmong(host, REFERENCES)) return REFERENCE_NOTE;
  return OTHER_NOTE;
};
