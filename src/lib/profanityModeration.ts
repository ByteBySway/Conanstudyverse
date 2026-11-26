export const EXP_PENALTY_AMOUNT = 5;
export const STUDY_CIRCLE_MODERATION_EVENT = 'studyverse:circle-moderation-warning';

export interface ModerationWarningPayload {
  maskedTerms: string[];
  category: string;
  deductedExp: number;
  newCircleExp: number;
  warningCount: number;
  message: string;
}

export class ModerationPenaltyError extends Error {
  readonly payload: ModerationWarningPayload;

  constructor(payload: ModerationWarningPayload) {
    super(payload.message);
    this.name = 'ModerationPenaltyError';
    this.payload = payload;
  }
}

export interface ModerationScanResult {
  isFlagged: boolean;
  category: string | null;
  maskedTerms: string[];
}

// Comprehensive Hindi / Hinglish abusive & slang vocabulary (word-boundary matched after normalization)
const HINDI_SLANG_WORDS = [
  'madarchod',
  'maadarchod',
  'maderchod',
  'madarchodh',
  'madarchot',
  'madrchod',
  'mdrchod',
  'madarchd',
  'bhenchod',
  'behenchod',
  'bhencho',
  'behencho',
  'bhnchod',
  'behanchod',
  'banchod',
  'bencho',
  'bhenchd',
  'bhadwa',
  'bhadwe',
  'bhadve',
  'bhadwi',
  'bhadwaa',
  'bhadwagiri',
  'bhosdike',
  'bhosadike',
  'bhosdi',
  'bhosda',
  'bhosada',
  'bhosdiwala',
  'bhosdiwale',
  'bhosdiwali',
  'bhosadpappu',
  'bsdk',
  'bsdi',
  'chutiya',
  'chutiye',
  'chutiyapa',
  'chutiyap',
  'chutiyapanti',
  'chootiya',
  'chootiye',
  'chut',
  'choot',
  'chutmarika',
  'chutmarike',
  'chutad',
  'chuttad',
  'chodu',
  'chodna',
  'chod',
  'chudai',
  'chudwana',
  'chudwa',
  'lund',
  'loda',
  'lauda',
  'laude',
  'lode',
  'lavda',
  'lavde',
  'lawda',
  'lawde',
  'lodu',
  'loduchand',
  'lundfakir',
  'gandu',
  'gaandu',
  'gaand',
  'gand',
  'gandmara',
  'gandmare',
  'gandfat',
  'gandmasti',
  'harami',
  'haramkhor',
  'haramzada',
  'haramzadi',
  'haramjade',
  'kamina',
  'kamine',
  'kameena',
  'kameene',
  'kamini',
  'kutta',
  'kutte',
  'kutiya',
  'kuttiya',
  'kutti',
  'suar',
  'suwar',
  'randi',
  'raandi',
  'raand',
  'rand',
  'randwa',
  'randibaaz',
  'chinal',
  'chinaal',
  'tawaif',
  'jhatu',
  'jhantu',
  'jhant',
  'jhaant',
  'tatte',
  'tatta',
  'mutth',
  'muth',
  'mutthal',
  'bakchod',
  'bakchodi',
  'dalla',
  'dallal',
  'tharki',
  'hawasi',
  'chakka',
  'hijda',
  'hijra',
  'saala',
  'saale',
  'saley',
  'mcbc',
  'tmkc',
  'mkc',
  'bkl',
  'bkc',
  'mc',
  'bc',
];

const HINDI_SLANG_PHRASES = [
  'teri maa',
  'teri ma',
  'teri behen',
  'teri bhen',
  'maa ki chut',
  'maa ka bhosda',
  'behen ke lode',
  'bhen ke lode',
  'behen ke takke',
  'behen ki chut',
  'ullu ka pattha',
  'baap ka loda',
];

const DEVANAGARI_SLANG_TERMS = [
  'मादरचोद',
  'मादरचोत',
  'बहनचोद',
  'भेनचोद',
  'बहनचो',
  'भड़वा',
  'भडवा',
  'भड़वे',
  'भड़वी',
  'भोसड़ीके',
  'भोसडीके',
  'भोसड़ी',
  'भोसड़ा',
  'चूतिया',
  'चूतिये',
  'चूत',
  'चोदू',
  'चोदना',
  'चुदाई',
  'लंड',
  'लौड़ा',
  'लौड़े',
  'लोड़ा',
  'लोड़े',
  'लवड़ा',
  'लवड़े',
  'गांडू',
  'गांड',
  'हरामी',
  'हरामखोर',
  'हरामजादा',
  'कमीना',
  'कमीने',
  'कमीनी',
  'रंडी',
  'रँडी',
  'कुतिया',
  'कुत्ता',
  'कुत्ते',
  'सूअर',
  'झांटू',
  'झांट',
  'टट्टे',
  'बकचोद',
  'बकचोदी',
  'छिनाल',
  'दल्ला',
  'तेरी माँ',
  'माँ की चूत',
  'बहन के लौड़े',
];

// Comprehensive English profanity, slurs, harassment & explicit terms (word-boundary matched)
const ENGLISH_SLANG_WORDS = [
  'fuck',
  'fucker',
  'fuckers',
  'fucked',
  'fucking',
  'fuckoff',
  'fck',
  'fuk',
  'fuker',
  'fuking',
  'fuc',
  'motherfucker',
  'motherfucking',
  'mofo',
  'mthrfckr',
  'shit',
  'shits',
  'shitty',
  'shithead',
  'bullshit',
  'dipshit',
  'apeshit',
  'horseshit',
  'batshit',
  'shite',
  'bitch',
  'bitches',
  'bitching',
  'bitchy',
  'btch',
  'bastard',
  'bastards',
  'asshole',
  'assholes',
  'arsehole',
  'arseholes',
  'jackass',
  'dumbass',
  'smartass',
  'fatass',
  'badass',
  'dick',
  'dicks',
  'dickhead',
  'cock',
  'cocks',
  'cocksucker',
  'pussy',
  'pussies',
  'cunt',
  'cunts',
  'twat',
  'twats',
  'wanker',
  'wankers',
  'prick',
  'pricks',
  'bellend',
  'bollocks',
  'tosser',
  'slut',
  'sluts',
  'slutty',
  'whore',
  'whores',
  'skank',
  'thot',
  'nigger',
  'niggers',
  'nigga',
  'niggas',
  'faggot',
  'faggots',
  'fag',
  'fags',
  'dyke',
  'tranny',
  'retard',
  'retarded',
  'retards',
  'spastic',
  'cuck',
  'incel',
  'stfu',
  'gtfo',
  'wtf',
  'kys',
  'porn',
  'porno',
  'pornography',
  'hentai',
  'xxx',
  'blowjob',
  'handjob',
  'rimjob',
  'cumshot',
  'dildo',
  'vibrator',
  'boobs',
  'tits',
  'titties',
  'milf',
  'nude',
  'nudes',
  'masturbate',
  'masturbation',
  'jerkoff',
  'wank',
  'scumbag',
  'douchebag',
  'douche',
  'crap',
  'asswipe',
  'butthole',
  'cumbucket',
  'cum',
  'jizz',
];

const ENGLISH_SLANG_PHRASES = [
  'son of a bitch',
  'piece of shit',
  'kill yourself',
  'go die',
  'shut the fuck up',
  'fuck you',
  'fuck off',
  'suck my dick',
  'eat shit',
];

const HINDI_SET = new Set(HINDI_SLANG_WORDS);
const ENGLISH_SET = new Set(ENGLISH_SLANG_WORDS);

function collapseRepeats(token: string, maxRun: number): string {
  if (!token) return token;
  let out = '';
  let prev = '';
  let count = 0;
  for (const ch of token) {
    if (ch === prev) {
      count += 1;
      if (count <= maxRun) out += ch;
    } else {
      prev = ch;
      count = 1;
      out += ch;
    }
  }
  return out;
}

function normalizeLeetspeak(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/4/g, 'a')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/!/g, 'i')
    .replace(/3/g, 'e')
    .replace(/\$/g, 's')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
}

function maskTerm(term: string): string {
  const clean = term.trim();
  if (clean.length <= 2) return `${clean[0] ?? '*'}*`;
  return `${clean[0]}${'*'.repeat(Math.min(8, clean.length - 2))}${clean[clean.length - 1]}`;
}

function checkNormalizedToken(
  token: string,
  maskedOut: Set<string>,
  categories: Set<string>,
): void {
  const variants = new Set<string>([
    token,
    collapseRepeats(token, 2),
    collapseRepeats(token, 1),
  ]);

  for (const variant of variants) {
    if (!variant) continue;
    if (HINDI_SET.has(variant)) {
      maskedOut.add(maskTerm(variant));
      categories.add('Hindi/Hinglish Slang');
      return;
    }
    if (ENGLISH_SET.has(variant)) {
      maskedOut.add(maskTerm(variant));
      categories.add('English Profanity');
      return;
    }
  }
}

function scanSingleField(
  rawText: string,
  maskedOut: Set<string>,
  categories: Set<string>,
): void {
  const text = rawText.normalize('NFKC').trim();
  if (!text) return;

  // 1. Check Devanagari slangs
  for (const term of DEVANAGARI_SLANG_TERMS) {
    if (text.includes(term)) {
      maskedOut.add(maskTerm(term));
      categories.add('Hindi Slang');
    }
  }

  // 2. Tokenize whitespace-separated words first, preserving intra-word symbols like f*ck / m@darch0d
  const rawChunks = text.split(/\s+/);
  const wordTokens: string[] = [];

  for (const chunk of rawChunks) {
    // Handle punctuation-separated sub-words like "hello,madarchod" or "you/bhenchod"
    // while ALSO checking the whole chunk joined (e.g., "f*u*c*k", "b.h.a.d.w.a")
    const joined = normalizeLeetspeak(chunk);
    if (joined) {
      checkNormalizedToken(joined, maskedOut, categories);
    }

    const subTokens = chunk.split(/[,.;:!?/\\()[\]{}"'<>|+=-]+/);
    for (const sub of subTokens) {
      const norm = normalizeLeetspeak(sub);
      if (norm) {
        wordTokens.push(norm);
        checkNormalizedToken(norm, maskedOut, categories);
      }
    }
  }

  // 3. Catch space-separated single-letter evasion like "m c", "b c", "b h a d w a", "f u c k"
  let i = 0;
  while (i < wordTokens.length) {
    if (wordTokens[i].length === 1) {
      let combined = '';
      let j = i;
      while (j < wordTokens.length && wordTokens[j].length === 1) {
        combined += wordTokens[j];
        j += 1;
      }
      if (combined.length >= 2) {
        checkNormalizedToken(combined, maskedOut, categories);
      }
      i = j;
    } else {
      i += 1;
    }
  }

  // 4. Multi-word phrase check on normalized token stream
  const normalizedSentence = wordTokens.map((t) => collapseRepeats(t, 2)).join(' ');
  for (const phrase of HINDI_SLANG_PHRASES) {
    if (normalizedSentence.includes(phrase)) {
      maskedOut.add(maskTerm(phrase));
      categories.add('Hindi/Hinglish Slang');
    }
  }
  for (const phrase of ENGLISH_SLANG_PHRASES) {
    if (normalizedSentence.includes(phrase)) {
      maskedOut.add(maskTerm(phrase));
      categories.add('English Profanity');
    }
  }
}

export function moderateStudyCircleText(fields: Array<string | undefined | null>): ModerationScanResult {
  const maskedOut = new Set<string>();
  const categories = new Set<string>();

  for (const field of fields) {
    if (typeof field === 'string' && field.trim().length > 0) {
      scanSingleField(field, maskedOut, categories);
    }
  }

  if (maskedOut.size === 0) {
    return { isFlagged: false, category: null, maskedTerms: [] };
  }

  return {
    isFlagged: true,
    category: Array.from(categories).join(' & '),
    maskedTerms: Array.from(maskedOut).slice(0, 5),
  };
}
