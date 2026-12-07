/* Round 11: a country as the roster feed names it ("USA", "France", "Bosnia and Herzegovina") -> {code ("FRA", the
   three letters shown beside the flag), iso ("FR", for the flag drawn by the phone's own emoji font)}. Only countries in
   this table get a flag; any other name gets none (never a guess). */
const T = [
  ['USA', 'US', 'United States', 'United States of America', 'U.S.A.'], ['CAN', 'CA', 'Canada'], ['FRA', 'FR', 'France'], ['GER', 'DE', 'Germany'], ['ITA', 'IT', 'Italy'],
  ['ESP', 'ES', 'Spain'], ['SLO', 'SI', 'Slovenia'], ['SRB', 'RS', 'Serbia'], ['CRO', 'HR', 'Croatia'], ['GRE', 'GR', 'Greece'], ['GEO', 'GE', 'Georgia'],
  ['LTU', 'LT', 'Lithuania'], ['LAT', 'LV', 'Latvia'], ['EST', 'EE', 'Estonia'], ['FIN', 'FI', 'Finland'], ['SWE', 'SE', 'Sweden'], ['NOR', 'NO', 'Norway'], ['DEN', 'DK', 'Denmark'],
  ['NED', 'NL', 'Netherlands'], ['BEL', 'BE', 'Belgium'], ['SUI', 'CH', 'Switzerland'], ['AUT', 'AT', 'Austria'], ['POL', 'PL', 'Poland'], ['CZE', 'CZ', 'Czech Republic', 'Czechia'],
  ['SVK', 'SK', 'Slovakia'], ['HUN', 'HU', 'Hungary'], ['ROU', 'RO', 'Romania'], ['BUL', 'BG', 'Bulgaria'], ['UKR', 'UA', 'Ukraine'], ['RUS', 'RU', 'Russia'], ['TUR', 'TR', 'Turkey', 'Türkiye'],
  ['BIH', 'BA', 'Bosnia and Herzegovina', 'Bosnia & Herzegovina', 'Bosnia'], ['MNE', 'ME', 'Montenegro'], ['MKD', 'MK', 'North Macedonia', 'Macedonia'], ['ISR', 'IL', 'Israel'],
  ['GBR', 'GB', 'United Kingdom', 'Great Britain', 'UK'], ['ENG', 'GB', 'England'], ['IRL', 'IE', 'Ireland'], ['POR', 'PT', 'Portugal'], ['ISL', 'IS', 'Iceland'],
  ['AUS', 'AU', 'Australia'], ['NZL', 'NZ', 'New Zealand'], ['JPN', 'JP', 'Japan'], ['CHN', 'CN', 'China'], ['KOR', 'KR', 'South Korea', 'Korea'], ['PHI', 'PH', 'Philippines'],
  ['NGR', 'NG', 'Nigeria'], ['SEN', 'SN', 'Senegal'], ['CMR', 'CM', 'Cameroon'], ['COD', 'CD', 'DR Congo', 'Democratic Republic of the Congo', 'Congo DR'], ['CGO', 'CG', 'Congo', 'Republic of the Congo'],
  ['MLI', 'ML', 'Mali'], ['SSD', 'SS', 'South Sudan'], ['SUD', 'SD', 'Sudan'], ['GHA', 'GH', 'Ghana'], ['EGY', 'EG', 'Egypt'], ['ANG', 'AO', 'Angola'], ['CIV', 'CI', 'Ivory Coast', "Cote d'Ivoire", "Côte d'Ivoire"],
  ['GUI', 'GN', 'Guinea'], ['TUN', 'TN', 'Tunisia'], ['MAR', 'MA', 'Morocco'], ['RSA', 'ZA', 'South Africa'], ['KEN', 'KE', 'Kenya'], ['UGA', 'UG', 'Uganda'], ['GAB', 'GA', 'Gabon'],
  ['BAH', 'BS', 'Bahamas', 'The Bahamas'], ['JAM', 'JM', 'Jamaica'], ['DOM', 'DO', 'Dominican Republic'], ['PUR', 'PR', 'Puerto Rico'], ['HAI', 'HT', 'Haiti'], ['CUB', 'CU', 'Cuba'],
  ['MEX', 'MX', 'Mexico'], ['BRA', 'BR', 'Brazil'], ['ARG', 'AR', 'Argentina'], ['VEN', 'VE', 'Venezuela'], ['COL', 'CO', 'Colombia'], ['URU', 'UY', 'Uruguay'], ['CHI', 'CL', 'Chile'],
  ['PAN', 'PA', 'Panama'], ['TTO', 'TT', 'Trinidad and Tobago'], ['ISV', 'VI', 'U.S. Virgin Islands', 'US Virgin Islands', 'Virgin Islands'], ['BAR', 'BB', 'Barbados'],
  ['LBN', 'LB', 'Lebanon'], ['IRN', 'IR', 'Iran'], ['JOR', 'JO', 'Jordan'], ['IND', 'IN', 'India'], ['TPE', 'TW', 'Taiwan', 'Chinese Taipei'],
];
const BY = new Map(); T.forEach(([code, iso, ...names]) => { [code, ...names].forEach((n) => BY.set(n.toLowerCase(), { code, iso })); });
/** countryOf(name) -> {name, code, flag (emoji)} or null */
export function countryOf(name) {
  const n = String(name || '').trim(); if (!n) return null; const hit = BY.get(n.toLowerCase()); if (!hit) return null;
  const flag = String.fromCodePoint(...[...hit.iso].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
  return { name: n, code: hit.code, flag };
}
