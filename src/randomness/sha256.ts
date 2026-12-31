// SHA-256, a published standard (FIPS 180-4): the hash behind every random
// number (D121). It is written here because the engine also runs in a browser,
// where Node's crypto does not exist and the browser's own hash only answers
// later, while the rules answer at once. It is checked with the published
// example (H1) and against Node's own SHA-256.
import { entryAt } from "../shared/entry-at.ts";

const BlockBytes = 64;
const RoundCount = 64;
/** The end mark, 1 byte, and the length of the message, 8 bytes. */
const EndBytes = 9;
const EndMark = 0x80;

/** What a hash is made of while it is worked out: 8 whole numbers of 32 bits. */
type EightWords = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

const FirstWords: EightWords = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
  0x1f83d9ab, 0x5be0cd19,
];

/** One for each round, from the standard. */
const RoundConstants: readonly number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

/**
 * The hash of a message.
 *
 * @example
 * sha256([97, 98, 99]).slice(0, 2); // [186, 120]: the hash of "abc" starts with ba78
 *
 * @param message Whole numbers from 0 to 255.
 * @returns 32 bytes, each one a number from 0 to 255.
 */
export function sha256(message: readonly number[]): readonly number[] {
  const padded = paddedMessage(message);
  let words = FirstWords;
  for (let start = 0; start < padded.length; start += BlockBytes) {
    words = afterBlock(words, padded.slice(start, start + BlockBytes));
  }
  return words.flatMap((word) => bytesOf(word >>> 0, 4));
}

/**
 * A whole number as bytes, with the largest part first. It divides instead of
 * moving bits, so it is exact up to 2^53, and not only up to 2^32.
 *
 * @example
 * bytesOf(258, 4); // [0, 0, 1, 2]
 *
 * @param value From 0, and small enough for that many bytes.
 */
export function bytesOf(value: number, byteCount: number): readonly number[] {
  const bytes: number[] = [];
  let rest = value;
  for (let index = 0; index < byteCount; index += 1) {
    bytes.unshift(rest % 256);
    rest = Math.floor(rest / 256);
  }
  return bytes;
}

/** The message, the end mark, zeros up to whole blocks, and its length in bits. */
function paddedMessage(message: readonly number[]): readonly number[] {
  const lastBlock = (message.length + EndBytes) % BlockBytes;
  const zeroCount = (BlockBytes - lastBlock) % BlockBytes;
  const zeros = Array.from({ length: zeroCount }, () => 0);
  return [...message, EndMark, ...zeros, ...bytesOf(message.length * 8, 8)];
}

/** One block, mixed into the words from before it, and then added to them. */
function afterBlock(before: EightWords, block: readonly number[]): EightWords {
  const after = roundWordsOf(block).reduce<EightWords>(afterRound, before);
  return [
    (before[0] + after[0]) | 0,
    (before[1] + after[1]) | 0,
    (before[2] + after[2]) | 0,
    (before[3] + after[3]) | 0,
    (before[4] + after[4]) | 0,
    (before[5] + after[5]) | 0,
    (before[6] + after[6]) | 0,
    (before[7] + after[7]) | 0,
  ];
}

/** One word for each round: the 16 of the block, and the ones mixed from them. */
function roundWordsOf(block: readonly number[]): readonly number[] {
  const words: number[] = [];
  for (let start = 0; start < BlockBytes; start += 4) {
    words.push(wordAt(block, start));
  }
  for (let round = words.length; round < RoundCount; round += 1) {
    const near = entryAt(words, round - 2);
    const far = entryAt(words, round - 15);
    const nearMix = turned(near, 17) ^ turned(near, 19) ^ (near >>> 10);
    const farMix = turned(far, 7) ^ turned(far, 18) ^ (far >>> 3);
    const kept = entryAt(words, round - 16) + entryAt(words, round - 7);
    words.push((kept + nearMix + farMix) | 0);
  }
  return words;
}

/** The 4 bytes from this place as one word, with the largest part first. */
function wordAt(bytes: readonly number[], start: number): number {
  return bytes
    .slice(start, start + 4)
    .reduce((word, byte) => (word << 8) | byte, 0);
}

/** The letters are the ones of the standard. */
function afterRound(
  [a, b, c, d, e, f, g, h]: EightWords,
  roundWord: number,
  round: number,
): EightWords {
  const mixOfE = turned(e, 6) ^ turned(e, 11) ^ turned(e, 25);
  const choice = (e & f) ^ (~e & g);
  const constant = entryAt(RoundConstants, round);
  const first = (h + mixOfE + choice + constant + roundWord) | 0;
  const mixOfA = turned(a, 2) ^ turned(a, 13) ^ turned(a, 22);
  const majority = (a & b) ^ (a & c) ^ (b & c);
  const second = (mixOfA + majority) | 0;
  return [(first + second) | 0, a, b, c, (d + first) | 0, e, f, g];
}

/** The bits of a word moved to the right; the ones that fall off come back on the left. */
function turned(word: number, bits: number): number {
  return (word >>> bits) | (word << (32 - bits));
}
