export type BitWidth = 'auto' | 8 | 16 | 32 | 64;
export type Radix = 2 | 8 | 10 | 16;

export interface NumberParseResult {
  value: bigint | null;
  error: string | null;
}

export interface NumberViews {
  hex: string;
  hexGrouped: string;
  decUnsigned: string;
  decSigned: string;
  oct: string;
  bin: string;
  binGrouped: string;
  bitCount: number;
  bits: (0 | 1)[]; // MSB to LSB
  bytesBE: Uint8Array;
  bytesLE: Uint8Array;
}

export interface MultiTypeDecodeResult {
  byteLength: number;
  u8?: number;
  i8?: number;
  u16BE?: number;
  u16LE?: number;
  i16BE?: number;
  i16LE?: number;
  u32BE?: number;
  u32LE?: number;
  i32BE?: number;
  i32LE?: number;
  u64BE?: string;
  u64LE?: string;
  i64BE?: string;
  i64LE?: string;
  f32BE?: number;
  f32LE?: number;
  f32CDAB?: number;
  f32BADC?: number;
  f64BE?: number;
  f64LE?: number;
}

export interface Float32EncodeResult {
  be: Uint8Array;
  le: Uint8Array;
  cdab: Uint8Array;
  badc: Uint8Array;
  sign: 0 | 1;
  exponentRaw: number;
  exponentUnbiased: number;
  mantissaHex: string;
  bits32: string;
}

export interface Float64EncodeResult {
  be: Uint8Array;
  le: Uint8Array;
  sign: 0 | 1;
  exponentRaw: number;
  exponentUnbiased: number;
  mantissaHex: string;
}

export function maskToWidth(value: bigint, width: BitWidth): bigint {
  if (width === 'auto') return value;
  return BigInt.asUintN(width, value);
}

export function parseNumberInput(
  raw: string,
  radix: Radix,
  width: BitWidth
): NumberParseResult {
  const cleaned = raw.trim().replace(/[_\s,]/g, '');
  if (!cleaned) {
    return { value: 0n, error: null };
  }

  let negative = false;
  let body = cleaned;
  if (body.startsWith('-')) {
    negative = true;
    body = body.slice(1);
  } else if (body.startsWith('+')) {
    body = body.slice(1);
  }

  if (radix === 16 && /^0[xX]/.test(body)) body = body.slice(2);
  if (radix === 2 && /^0[bB]/.test(body)) body = body.slice(2);
  if (radix === 8 && /^0[oO]/.test(body)) body = body.slice(2);

  if (!body) {
    return { value: 0n, error: null };
  }

  const patterns: Record<Radix, RegExp> = {
    2: /^[01]+$/,
    8: /^[0-7]+$/,
    10: /^[0-9]+$/,
    16: /^[0-9a-fA-F]+$/,
  };

  if (!patterns[radix].test(body)) {
    return {
      value: null,
      error: `输入包含非 ${radix} 进制字符`,
    };
  }

  try {
    let parsed: bigint;
    if (radix === 16) parsed = BigInt('0x' + body);
    else if (radix === 2) parsed = BigInt('0b' + body);
    else if (radix === 8) parsed = BigInt('0o' + body);
    else parsed = BigInt(body);

    if (negative) parsed = -parsed;
    return { value: maskToWidth(parsed, width), error: null };
  } catch {
    return { value: null, error: '数值解析失败' };
  }
}

function groupFromRight(str: string, groupSize: number, sep = ' '): string {
  const rem = str.length % groupSize;
  const parts: string[] = [];
  if (rem > 0) parts.push(str.slice(0, rem));
  for (let i = rem; i < str.length; i += groupSize) {
    parts.push(str.slice(i, i + groupSize));
  }
  return parts.join(sep);
}

export function formatNumberViews(value: bigint, width: BitWidth): NumberViews {
  const effectiveBits =
    width === 'auto'
      ? Math.max(8, Math.ceil(Math.max(1, (value < 0n ? -value : value).toString(2).length) / 8) * 8)
      : width;

  const unsignedVal =
    width === 'auto' ? (value < 0n ? BigInt.asUintN(effectiveBits, value) : value) : BigInt.asUintN(width, value);
  const signedVal =
    width === 'auto' ? value : BigInt.asIntN(width, unsignedVal);

  const hexDigits = width === 'auto' ? Math.max(2, Math.ceil(unsignedVal.toString(16).length / 2) * 2) : width / 4;
  const hex = unsignedVal.toString(16).toUpperCase().padStart(hexDigits, '0');
  const hexGrouped = groupFromRight(hex, 2, ' ');

  const displayBits = Math.min(effectiveBits, 64);
  const binRaw = unsignedVal.toString(2);
  const binPadded =
    width === 'auto'
      ? binRaw.padStart(Math.ceil(binRaw.length / 4) * 4 || 4, '0')
      : binRaw.padStart(width, '0');
  const binGrouped = groupFromRight(binPadded, 4, ' ');

  const bits: (0 | 1)[] = [];
  for (let i = displayBits - 1; i >= 0; i--) {
    bits.push(((unsignedVal >> BigInt(i)) & 1n) === 1n ? 1 : 0);
  }

  const byteLen = hex.length / 2;
  const bytesBE = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytesBE[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  const bytesLE = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytesLE[i] = bytesBE[byteLen - 1 - i];
  }

  return {
    hex,
    hexGrouped,
    decUnsigned: unsignedVal.toString(10),
    decSigned: signedVal.toString(10),
    oct: unsignedVal.toString(8),
    bin: binPadded,
    binGrouped,
    bitCount: displayBits,
    bits,
    bytesBE,
    bytesLE,
  };
}

export function toggleBit(value: bigint, bitIndex: number, width: BitWidth): bigint {
  const toggled = value ^ (1n << BigInt(bitIndex));
  return maskToWidth(toggled, width);
}

export function decodeBytesAsTypes(bytes: Uint8Array): MultiTypeDecodeResult {
  const len = bytes.length;
  const result: MultiTypeDecodeResult = { byteLength: len };
  if (len === 0) return result;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (len >= 1) {
    result.u8 = view.getUint8(0);
    result.i8 = view.getInt8(0);
  }
  if (len >= 2) {
    result.u16BE = view.getUint16(0, false);
    result.u16LE = view.getUint16(0, true);
    result.i16BE = view.getInt16(0, false);
    result.i16LE = view.getInt16(0, true);
  }
  if (len >= 4) {
    result.u32BE = view.getUint32(0, false);
    result.u32LE = view.getUint32(0, true);
    result.i32BE = view.getInt32(0, false);
    result.i32LE = view.getInt32(0, true);
    result.f32BE = view.getFloat32(0, false);
    result.f32LE = view.getFloat32(0, true);

    // Modbus float byte orders:
    // ABCD = BE (bytes 0,1,2,3)
    // DCBA = LE (bytes 3,2,1,0)
    // CDAB = Mid-Little / Word-swapped BE (bytes 2,3,0,1 -> BE float)
    // BADC = Mid-Big / Byte-swapped BE (bytes 1,0,3,2 -> BE float)
    const cdab = new Uint8Array([bytes[2], bytes[3], bytes[0], bytes[1]]);
    const badc = new Uint8Array([bytes[1], bytes[0], bytes[3], bytes[2]]);
    result.f32CDAB = new DataView(cdab.buffer).getFloat32(0, false);
    result.f32BADC = new DataView(badc.buffer).getFloat32(0, false);
  }
  if (len >= 8) {
    result.u64BE = view.getBigUint64(0, false).toString(10);
    result.u64LE = view.getBigUint64(0, true).toString(10);
    result.i64BE = view.getBigInt64(0, false).toString(10);
    result.i64LE = view.getBigInt64(0, true).toString(10);
    result.f64BE = view.getFloat64(0, false);
    result.f64LE = view.getFloat64(0, true);
  }

  return result;
}

export function encodeFloat32(value: number): Float32EncodeResult {
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setFloat32(0, value, false);
  const be = new Uint8Array(buf.slice(0));
  const le = new Uint8Array([be[3], be[2], be[1], be[0]]);
  const cdab = new Uint8Array([be[2], be[3], be[0], be[1]]);
  const badc = new Uint8Array([be[1], be[0], be[3], be[2]]);

  const raw = view.getUint32(0, false);
  const sign = ((raw >>> 31) & 1) as 0 | 1;
  const exponentRaw = (raw >>> 23) & 0xff;
  const mantissa = raw & 0x7fffff;

  return {
    be,
    le,
    cdab,
    badc,
    sign,
    exponentRaw,
    exponentUnbiased: exponentRaw - 127,
    mantissaHex: '0x' + mantissa.toString(16).toUpperCase().padStart(6, '0'),
    bits32: raw.toString(2).padStart(32, '0'),
  };
}

export function encodeFloat64(value: number): Float64EncodeResult {
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setFloat64(0, value, false);
  const be = new Uint8Array(buf.slice(0));
  const le = new Uint8Array(be).reverse();

  const raw = view.getBigUint64(0, false);
  const sign = Number((raw >> 63n) & 1n) as 0 | 1;
  const exponentRaw = Number((raw >> 52n) & 0x7ffn);
  const mantissa = raw & 0xfffffffffffffn;

  return {
    be,
    le,
    sign,
    exponentRaw,
    exponentUnbiased: exponentRaw - 1023,
    mantissaHex: '0x' + mantissa.toString(16).toUpperCase().padStart(13, '0'),
  };
}
