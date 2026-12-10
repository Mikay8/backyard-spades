// Shared-game challenges: a whole game travels as a short code. The seed
// deals the identical cards on the receiving phone, so no server and no
// account are involved. The sender's result rides in the code on the
// honor system; the copy never claims it was verified.
import { CAST } from '../constants/cast';
import { ITEMS, effectiveStats, itemById } from '../constants/items';
import { PARTNERS, partnerById } from '../constants/partners';
import type { Difficulty } from '../constants/difficulty';
import type { HouseRules } from '../constants/houseRules';
import { createGame, replayCloverIfNeeded, type GameState } from './game';

export interface ChallengeData {
  seed: number;
  partnerId: string;
  /** Item locked onto the partner (null = bare). Wearables only. */
  itemId: string | null;
  opponents: [string, string];
  difficulty: Difficulty;
  rules: HouseRules;
  /** Points to win: 250 quick, 500 classic. */
  target: number;
  senderWon: boolean;
  senderUs: number;
  senderThem: number;
  /** The sender's chemistry level (0-3) and promise visibility, so the
   *  receiver's partner plays with the same teamwork perks. */
  chemistryLevel: number;
  seePartnerPromise: boolean;
  /** Deals where the sender used a Lucky Clover; replayed exactly. */
  cloverDeals: number[];
  /** The sender's lying setting, so a straight game shares as one. */
  liesEnabled: boolean;
}

const WEARABLES = ITEMS.filter((i) => !i.once);
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'expert'];
const EXTRAS: HouseRules['extras'][] = ['standard', 'double', 'off'];

// Crockford base32 (no I, L, O, U — nothing that reads as another letter).
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const VERSION = 1;

const checksum = (bytes: number[]): number => bytes.reduce((a, b) => (a + b) % 251, 0);

const toBase32 = (bytes: number[]): string => {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
};

const fromBase32 = (text: string): number[] | null => {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of text) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) return null;
    value = (value << 5) | idx;
    bits += 5;
    while (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return out;
};

const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number): number[] => [(n >>> 8) & 255, n & 255];
const readU32 = (b: number[], at: number): number =>
  ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const readU16 = (b: number[], at: number): number => (b[at] << 8) | b[at + 1];

const rulesFlags = (r: HouseRules): number =>
  (r.leadSpadesAnytime ? 1 : 0) |
  (EXTRAS.indexOf(r.extras) << 1) |
  (r.blindGoZero ? 8 : 0) |
  (r.firstRoundClub ? 16 : 0);

/** Encode a finished game as a shareable code, e.g. BS1-7K2P-9QX4-M3. */
export const encodeChallenge = (d: ChallengeData): string => {
  const partnerIdx = PARTNERS.findIndex((p) => p.id === d.partnerId);
  const itemIdx = d.itemId ? WEARABLES.findIndex((i) => i.id === d.itemId) : 255;
  const oppL = CAST.findIndex((c) => c.id === d.opponents[0]);
  const oppR = CAST.findIndex((c) => c.id === d.opponents[1]);
  const cloverMask = d.cloverDeals.reduce((m, deal) => (deal >= 1 && deal <= 24 ? m | (1 << (deal - 1)) : m), 0);
  const bytes = [
    VERSION,
    ...u32(d.seed >>> 0),
    partnerIdx,
    itemIdx < 0 ? 255 : itemIdx,
    oppL,
    oppR,
    DIFFICULTIES.indexOf(d.difficulty),
    rulesFlags(d.rules),
    d.target === 500 ? 1 : 0,
    d.senderWon ? 1 : 0,
    ...u16(Math.max(0, Math.min(65535, d.senderUs))),
    ...u16(Math.max(0, Math.min(65535, d.senderThem))),
    (Math.max(0, Math.min(3, d.chemistryLevel)) & 3) | (d.seePartnerPromise ? 4 : 0) | (d.liesEnabled ? 8 : 0),
    cloverMask & 255,
    (cloverMask >> 8) & 255,
    (cloverMask >> 16) & 255,
  ];
  const body = toBase32([...bytes, checksum(bytes)]);
  const grouped = body.match(/.{1,4}/g)?.join('-') ?? body;
  return `BS1-${grouped}`;
};

/** Decode a code someone sent. Null when it is not a valid code. */
export const decodeChallenge = (raw: string): ChallengeData | null => {
  const cleaned = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const body = cleaned.startsWith('BS1') ? cleaned.slice(3) : cleaned;
  const bytes = fromBase32(body);
  if (!bytes || bytes.length !== 22) return null;
  const payload = bytes.slice(0, 21);
  if (checksum(payload) !== bytes[21]) return null;
  if (payload[0] !== VERSION) return null;
  const partner = PARTNERS[payload[5]];
  const item = payload[6] === 255 ? null : WEARABLES[payload[6]];
  const oppL = CAST[payload[7]];
  const oppR = CAST[payload[8]];
  const difficulty = DIFFICULTIES[payload[9]];
  const extras = EXTRAS[(payload[10] >> 1) & 3];
  if (!partner || !oppL || !oppR || !difficulty || !extras) return null;
  if (payload[6] !== 255 && !item) return null;
  if (oppL.id === oppR.id || oppL.id === partner.id || oppR.id === partner.id) return null;
  return {
    seed: readU32(payload, 1),
    partnerId: partner.id,
    itemId: item?.id ?? null,
    opponents: [oppL.id, oppR.id],
    difficulty,
    rules: {
      leadSpadesAnytime: (payload[10] & 1) !== 0,
      extras,
      blindGoZero: (payload[10] & 8) !== 0,
      firstRoundClub: (payload[10] & 16) !== 0,
    },
    target: payload[11] === 1 ? 500 : 250,
    senderWon: payload[12] === 1,
    senderUs: readU16(payload, 13),
    senderThem: readU16(payload, 15),
    chemistryLevel: payload[17] & 3,
    seePartnerPromise: (payload[17] & 4) !== 0,
    liesEnabled: (payload[17] & 8) !== 0,
    cloverDeals: Array.from({ length: 24 }, (_, i) => i + 1).filter(
      (deal) => ((payload[18] | (payload[19] << 8) | (payload[20] << 16)) >> (deal - 1)) & 1,
    ),
  };
};

/** Start the shared game: same seed, same partner wearing the locked
 *  item, same opponents, difficulty, rules, chemistry perks, and promise
 *  visibility the sender played with. The sender's Lucky Clover redeals
 *  replay exactly (they are seeded), so the cards match deal for deal. */
export const createChallengeGame = (d: ChallengeData, playerRank?: number): GameState =>
  replayCloverIfNeeded(
    createGame({
      partnerId: d.partnerId,
      seed: d.seed,
      opponents: d.opponents,
      difficulty: d.difficulty,
      playerRank,
      rules: d.rules,
      target: d.target,
      partnerTraits: effectiveStats(partnerById(d.partnerId), itemById(d.itemId)),
      chemistryLevel: d.chemistryLevel,
      seePartnerPromise: d.seePartnerPromise,
      liesEnabled: d.liesEnabled,
      cloverDeals: d.cloverDeals,
      challenge: {
        itemId: d.itemId,
        senderWon: d.senderWon,
        senderUs: d.senderUs,
        senderThem: d.senderThem,
      },
    }),
  );

export const challengeLink = (code: string): string =>
  `https://backyard-spades-production.up.railway.app/challenge?c=${encodeURIComponent(code)}`;

/** The share-sheet text. The code rides along so it survives anywhere
 *  links get stripped. */
export const buildChallengeShareText = (d: ChallengeData, code: string): string => {
  const partner = partnerById(d.partnerId);
  const item = itemById(d.itemId);
  const itemLine = item ? ` wearing the ${item.name}` : '';
  const result = d.senderWon
    ? `I won ${d.senderUs} to ${d.senderThem}`
    : `I lost ${d.senderThem} to ${d.senderUs}`;
  return [
    `Backyard Spades shared game: ${result} with ${partner.name}${itemLine}.`,
    'Same cards, your turn. Beat my score?',
    challengeLink(code),
    `Code: ${code}`,
  ].join('\n');
};
