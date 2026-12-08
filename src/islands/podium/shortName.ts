// The badge on each podium place: the name students actually use ("UTM",
// "UiTM", "UNIMAS"), not plain initials, which would get the well-known ones
// wrong. Names not in the list keep a bracketed acronym, stay as they are if
// already short, or fall back to initials (at most 5 letters).
const KNOWN: Record<string, string> = {
  'universiti teknologi malaysia': 'UTM',
  'universiti teknologi mara': 'UiTM',
  'universiti malaya': 'UM',
  'universiti kebangsaan malaysia': 'UKM',
  'universiti putra malaysia': 'UPM',
  'universiti sains malaysia': 'USM',
  'universiti islam antarabangsa malaysia': 'UIAM',
  'universiti utara malaysia': 'UUM',
  'universiti malaysia sabah': 'UMS',
  'universiti malaysia sarawak': 'UNIMAS',
  'universiti malaysia perlis': 'UniMAP',
  'universiti teknikal malaysia melaka': 'UTeM',
  'universiti tun hussein onn malaysia': 'UTHM',
  'universiti malaysia pahang': 'UMP',
  'universiti malaysia pahang al-sultan abdullah': 'UMPSA',
  'universiti pendidikan sultan idris': 'UPSI',
  'universiti sains islam malaysia': 'USIM',
  'universiti malaysia terengganu': 'UMT',
  'universiti malaysia kelantan': 'UMK',
  'universiti sultan zainal abidin': 'UniSZA',
  'universiti pertahanan nasional malaysia': 'UPNM',
  'universiti teknologi petronas': 'UTP',
  'universiti tenaga nasional': 'UNITEN',
  'multimedia university': 'MMU',
};

const SMALL = new Set(['dan', 'and', 'of', 'the', 'di', 'de']);

export function shortName(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return '?';
  const known = KNOWN[clean.toLowerCase()];
  if (known) return known;
  const bracket = clean.match(/\(([A-Za-z][A-Za-z.'-]{1,7})\)/);
  if (bracket) return bracket[1];
  if (!clean.includes(' ') && clean.length <= 8) return clean;
  const initials = clean.split(' ').filter((w) => !SMALL.has(w.toLowerCase()) && /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join('');
  return initials.slice(0, 5) || clean.slice(0, 3).toUpperCase();
}
