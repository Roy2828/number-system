import { BitWidth, maskToWidth } from './numberBase';

export interface BitwiseOpsResult {
  and: bigint;
  or: bigint;
  xor: bigint;
  notA: bigint;
  shl: bigint;
  shr: bigint;
}

export function computeBitwiseOps(
  a: bigint,
  b: bigint,
  shift: number,
  width: BitWidth
): BitwiseOpsResult {
  const safeShift = BigInt(Math.max(0, Math.min(64, Math.floor(shift))));
  const effectiveWidth: BitWidth = width === 'auto' ? 32 : width;
  const maskedA = maskToWidth(a, effectiveWidth);
  const maskedB = maskToWidth(b, effectiveWidth);

  return {
    and: maskToWidth(maskedA & maskedB, effectiveWidth),
    or: maskToWidth(maskedA | maskedB, effectiveWidth),
    xor: maskToWidth(maskedA ^ maskedB, effectiveWidth),
    notA: maskToWidth(~maskedA, effectiveWidth),
    shl: maskToWidth(maskedA << safeShift, effectiveWidth),
    shr: maskToWidth(maskedA >> safeShift, effectiveWidth),
  };
}

export interface BitfieldResult {
  highBit: number;
  lowBit: number;
  bitLength: number;
  mask: bigint;
  extracted: bigint;
  expression: string;
}

export function extractBitfield(
  value: bigint,
  highBit: number,
  lowBit: number
): BitfieldResult {
  const hi = Math.max(0, Math.min(63, Math.max(highBit, lowBit)));
  const lo = Math.max(0, Math.min(63, Math.min(highBit, lowBit)));
  const bitLength = hi - lo + 1;
  const mask = (1n << BigInt(bitLength)) - 1n;
  const extracted = (value >> BigInt(lo)) & mask;
  const maskHex = '0x' + mask.toString(16).toUpperCase();
  const expression = lo === 0 ? `(val & ${maskHex})` : `((val >> ${lo}) & ${maskHex})`;

  return {
    highBit: hi,
    lowBit: lo,
    bitLength,
    mask,
    extracted,
    expression,
  };
}

export interface ByteDiffItem {
  index: number;
  byteA: number | null;
  byteB: number | null;
  changed: boolean;
  xorMask: number | null;
  flippedBits: number[];
}

export function diffFrames(frameA: Uint8Array, frameB: Uint8Array): ByteDiffItem[] {
  const maxLen = Math.max(frameA.length, frameB.length);
  const items: ByteDiffItem[] = [];

  for (let i = 0; i < maxLen; i++) {
    const a = i < frameA.length ? frameA[i] : null;
    const b = i < frameB.length ? frameB[i] : null;
    const changed = a !== b;
    const xorMask = a !== null && b !== null ? a ^ b : null;
    const flippedBits: number[] = [];

    if (xorMask !== null && xorMask !== 0) {
      for (let bit = 7; bit >= 0; bit--) {
        if ((xorMask >> bit) & 1) flippedBits.push(bit);
      }
    }

    items.push({
      index: i,
      byteA: a,
      byteB: b,
      changed,
      xorMask,
      flippedBits,
    });
  }

  return items;
}
