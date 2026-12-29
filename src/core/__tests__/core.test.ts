import { describe, expect, it } from 'vitest';
import {
  formatAscii,
  formatBase64,
  formatBin,
  formatCodeArray,
  formatDec,
  formatHex,
  parseAscii,
  parseBase64,
  parseBin,
  parseDec,
  parseHex,
  reverseBytes,
  swapEndianWords,
} from '../byteStream';
import {
  decodeBytesAsTypes,
  encodeFloat32,
  formatNumberViews,
  parseNumberInput,
  toggleBit,
} from '../numberBase';
import {
  computeAllChecksums,
  computeCrc,
  CRC_PRESETS,
  verifyTrailingChecksum,
} from '../checksum';
import { computeBitwiseOps, diffFrames, extractBitfield } from '../bitwiseDiff';

describe('byteStream', () => {
  it('parses flexible hex formats', () => {
    expect(Array.from(parseHex('AA 55 01 02').bytes)).toEqual([0xaa, 0x55, 0x01, 0x02]);
    expect(Array.from(parseHex('0xAA, 0x55, 0x01').bytes)).toEqual([0xaa, 0x55, 0x01]);
    expect(Array.from(parseHex('AA:55:FF').bytes)).toEqual([0xaa, 0x55, 0xff]);
    expect(Array.from(parseHex('{0x01, 0x03, 0x00, 0x0A};').bytes)).toEqual([1, 3, 0, 10]);
    expect(Array.from(parseHex('AA5501').bytes)).toEqual([0xaa, 0x55, 0x01]);
    const odd = parseHex('1AB');
    expect(Array.from(odd.bytes)).toEqual([0x01, 0xab]);
    expect(odd.warning).toBeTruthy();
    expect(parseHex('GG 11').error).toBeTruthy();
  });

  it('parses and formats ASCII with escapes', () => {
    const res = parseAscii('AT+VER\\r\\n\\x00', true);
    expect(formatHex(res.bytes)).toBe('41 54 2B 56 45 52 0D 0A 00');
    expect(formatAscii(res.bytes, { escapeNonPrintable: true })).toBe('AT+VER\\r\\n\\0');
  });

  it('round-trips BIN, DEC, Base64, and code arrays', () => {
    const sample = new Uint8Array([0xaa, 0x55, 0x80, 0x7f]);
    expect(Array.from(parseBin(formatBin(sample)).bytes)).toEqual(Array.from(sample));
    expect(Array.from(parseDec(formatDec(sample, { signed: false }), false).bytes)).toEqual(
      Array.from(sample)
    );
    expect(formatDec(sample, { signed: true })).toBe('-86 85 -128 127');
    expect(Array.from(parseDec('-86 85 -128 127', true).bytes)).toEqual(Array.from(sample));
    expect(Array.from(parseBase64(formatBase64(sample)).bytes)).toEqual(Array.from(sample));
    expect(formatCodeArray(sample, 'c')).toBe('uint8_t frame[4] = { 0xAA, 0x55, 0x80, 0x7F };');
  });

  it('reverses bytes and swaps endian words', () => {
    const sample = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
    expect(formatHex(reverseBytes(sample))).toBe('04 03 02 01');
    expect(formatHex(swapEndianWords(sample, 2))).toBe('02 01 04 03');
    expect(formatHex(swapEndianWords(sample, 4))).toBe('04 03 02 01');
  });
});

describe('numberBase', () => {
  it('handles signed/unsigned fixed-width two complement and bit toggling', () => {
    const parsed = parseNumberInput('-1', 10, 8);
    expect(parsed.value).toBe(255n);
    const views = formatNumberViews(parsed.value!, 8);
    expect(views.hex).toBe('FF');
    expect(views.decUnsigned).toBe('255');
    expect(views.decSigned).toBe('-1');
    expect(views.bin).toBe('11111111');

    const clearedBit0 = toggleBit(parsed.value!, 0, 8);
    expect(clearedBit0).toBe(254n);
  });

  it('decodes and encodes IEEE 754 Float32 in BE/LE/CDAB/BADC', () => {
    const encoded = encodeFloat32(25.5);
    expect(formatHex(encoded.be)).toBe('41 CC 00 00');
    expect(formatHex(encoded.le)).toBe('00 00 CC 41');
    expect(formatHex(encoded.cdab)).toBe('00 00 41 CC');
    expect(formatHex(encoded.badc)).toBe('CC 41 00 00');

    const decodedFromBE = decodeBytesAsTypes(encoded.be);
    expect(decodedFromBE.f32BE).toBeCloseTo(25.5, 5);
    const decodedFromCDAB = decodeBytesAsTypes(encoded.cdab);
    expect(decodedFromCDAB.f32CDAB).toBeCloseTo(25.5, 5);
    const decodedFromBADC = decodeBytesAsTypes(encoded.badc);
    expect(decodedFromBADC.f32BADC).toBeCloseTo(25.5, 5);
  });
});

describe('checksum', () => {
  const checkVector = new TextEncoder().encode('123456789');

  it('matches standard RevEng CRC check vectors for "123456789"', () => {
    const expected: Record<string, number> = {
      'crc16-modbus': 0x4b37,
      'crc16-ccitt-false': 0x29b1,
      'crc16-xmodem': 0x31c3,
      'crc16-kermit': 0x2189,
      'crc16-ibm': 0xbb3d,
      crc8: 0xf4,
      'crc8-maxim': 0xa1,
      crc32: 0xcbf43926,
    };

    for (const preset of CRC_PRESETS) {
      const computed = computeCrc(checkVector, preset);
      expect(computed, preset.id).toBe(expected[preset.id]);
    }
  });

  it('verifies a real Modbus RTU frame (01 03 00 00 00 02 C4 0B)', () => {
    const frame = parseHex('01 03 00 00 00 02 C4 0B').bytes;
    const verification = verifyTrailingChecksum(frame, 'crc16-modbus', 'LE');
    expect(verification.valid).toBe(true);
    expect(verification.expectedHex).toBe('C4 0B');
  });

  it('computes BCC, SUM-8, LRC, and SUM-16 accurately', () => {
    const payload = new Uint8Array([0xaa, 0x55, 0x01, 0x02]);
    const all = computeAllChecksums(payload);
    const byId = Object.fromEntries(all.map((r) => [r.id, r]));
    expect(byId['bcc-xor8'].value).toBe(0xaa ^ 0x55 ^ 0x01 ^ 0x02);
    expect(byId['sum8'].value).toBe((0xaa + 0x55 + 0x01 + 0x02) & 0xff);
    expect((byId['sum8'].value + byId['lrc-twos'].value) & 0xff).toBe(0);
    expect(byId['sum16'].value).toBe(0xaa + 0x55 + 0x01 + 0x02);
  });
});

describe('bitwiseDiff', () => {
  it('computes bitwise operations and bitfield extraction', () => {
    const ops = computeBitwiseOps(0xf0n, 0x3cn, 2, 8);
    expect(ops.and).toBe(0x30n);
    expect(ops.or).toBe(0xfcn);
    expect(ops.xor).toBe(0xccn);
    expect(ops.notA).toBe(0x0fn);
    expect(ops.shl).toBe(0xc0n);
    expect(ops.shr).toBe(0x3cn);

    const bf = extractBitfield(0b10110100n, 5, 2);
    expect(bf.extracted).toBe(0b1101n);
    expect(bf.expression).toBe('((val >> 2) & 0xF)');
  });

  it('diffs two BLE/serial frames byte-by-byte and bit-by-bit', () => {
    const a = new Uint8Array([0xaa, 0x01, 0x10]);
    const b = new Uint8Array([0xaa, 0x03, 0x10, 0xff]);
    const diff = diffFrames(a, b);
    expect(diff).toHaveLength(4);
    expect(diff[0].changed).toBe(false);
    expect(diff[1].changed).toBe(true);
    expect(diff[1].flippedBits).toEqual([1]);
    expect(diff[3].byteA).toBeNull();
    expect(diff[3].byteB).toBe(0xff);
  });
});
