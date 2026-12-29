export interface CrcParams {
  id: string;
  name: string;
  category: 'crc8' | 'crc16' | 'crc32';
  width: 8 | 16 | 32;
  poly: number;
  init: number;
  refIn: boolean;
  refOut: boolean;
  xorOut: number;
  description: string;
}

export interface ChecksumResult {
  id: string;
  name: string;
  category: 'crc8' | 'crc16' | 'crc32' | 'sum';
  byteLength: 1 | 2 | 4;
  value: number;
  hexBE: string;
  hexLE: string;
  bytesBE: Uint8Array;
  bytesLE: Uint8Array;
  description: string;
}

export const CRC_PRESETS: CrcParams[] = [
  {
    id: 'crc16-modbus',
    name: 'CRC-16 / MODBUS',
    category: 'crc16',
    width: 16,
    poly: 0x8005,
    init: 0xffff,
    refIn: true,
    refOut: true,
    xorOut: 0x0000,
    description: 'RS485 / Modbus RTU 最常用（报文末尾通常为低字节在前 LE）',
  },
  {
    id: 'crc16-ccitt-false',
    name: 'CRC-16 / CCITT-FALSE',
    category: 'crc16',
    width: 16,
    poly: 0x1021,
    init: 0xffff,
    refIn: false,
    refOut: false,
    xorOut: 0x0000,
    description: 'BLE / 嵌入式通信协议常用 (Poly 0x1021, Init 0xFFFF)',
  },
  {
    id: 'crc16-xmodem',
    name: 'CRC-16 / XMODEM',
    category: 'crc16',
    width: 16,
    poly: 0x1021,
    init: 0x0000,
    refIn: false,
    refOut: false,
    xorOut: 0x0000,
    description: '串口固件升级 XMODEM / YMODEM 协议',
  },
  {
    id: 'crc16-kermit',
    name: 'CRC-16 / KERMIT',
    category: 'crc16',
    width: 16,
    poly: 0x1021,
    init: 0x0000,
    refIn: true,
    refOut: true,
    xorOut: 0x0000,
    description: 'CRC-16/CCITT-TRUE (Reflected)',
  },
  {
    id: 'crc16-ibm',
    name: 'CRC-16 / IBM (ARC)',
    category: 'crc16',
    width: 16,
    poly: 0x8005,
    init: 0x0000,
    refIn: true,
    refOut: true,
    xorOut: 0x0000,
    description: 'USB / LHA / 工业串口常用',
  },
  {
    id: 'crc8',
    name: 'CRC-8 (SMBus)',
    category: 'crc8',
    width: 8,
    poly: 0x07,
    init: 0x00,
    refIn: false,
    refOut: false,
    xorOut: 0x00,
    description: 'I2C / SMBus / 传感器短帧校验',
  },
  {
    id: 'crc8-maxim',
    name: 'CRC-8 / MAXIM (Dallas)',
    category: 'crc8',
    width: 8,
    poly: 0x31,
    init: 0x00,
    refIn: true,
    refOut: true,
    xorOut: 0x00,
    description: 'DS18B20 / 1-Wire 传感器总线校验',
  },
  {
    id: 'crc32',
    name: 'CRC-32 (IEEE 802.3)',
    category: 'crc32',
    width: 32,
    poly: 0x04c11db7,
    init: 0xffffffff,
    refIn: true,
    refOut: true,
    xorOut: 0xffffffff,
    description: 'BLE OTA 固件校验 / Ethernet / ZIP / PNG',
  },
];

function reflectBits(val: number, width: number): number {
  let res = 0;
  for (let i = 0; i < width; i++) {
    if ((val >>> i) & 1) {
      res |= 1 << (width - 1 - i);
    }
  }
  return res >>> 0;
}

export function computeCrc(bytes: Uint8Array, params: Omit<CrcParams, 'id' | 'name' | 'category' | 'description'>): number {
  const { width, poly, init, refIn, refOut, xorOut } = params;
  const mask = width === 32 ? 0xffffffff : ((1 << width) - 1) >>> 0;
  const topBit = (1 << (width - 1)) >>> 0;

  let crc = init >>> 0;

  for (let i = 0; i < bytes.length; i++) {
    let cur = bytes[i];
    if (refIn) {
      cur = reflectBits(cur, 8);
    }
    crc = (crc ^ ((cur << (width - 8)) >>> 0)) >>> 0;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & topBit) !== 0) {
        crc = (((crc << 1) >>> 0) ^ poly) >>> 0;
      } else {
        crc = (crc << 1) >>> 0;
      }
    }
    crc = (crc & mask) >>> 0;
  }

  if (refOut) {
    crc = reflectBits(crc, width);
  }

  return ((crc ^ xorOut) & mask) >>> 0;
}

function valueToBytes(value: number, byteLength: 1 | 2 | 4): { bytesBE: Uint8Array; bytesLE: Uint8Array; hexBE: string; hexLE: string } {
  const bytesBE = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytesBE[byteLength - 1 - i] = (value >>> (i * 8)) & 0xff;
  }
  const bytesLE = new Uint8Array(bytesBE).reverse();
  const toSpacedHex = (arr: Uint8Array) =>
    Array.from(arr, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

  return {
    bytesBE,
    bytesLE,
    hexBE: toSpacedHex(bytesBE),
    hexLE: toSpacedHex(bytesLE),
  };
}

export function computeAllChecksums(bytes: Uint8Array): ChecksumResult[] {
  const results: ChecksumResult[] = [];

  for (const preset of CRC_PRESETS) {
    const val = computeCrc(bytes, preset);
    const byteLength = (preset.width / 8) as 1 | 2 | 4;
    const formatted = valueToBytes(val, byteLength);
    results.push({
      id: preset.id,
      name: preset.name,
      category: preset.category,
      byteLength,
      value: val,
      ...formatted,
      description: preset.description,
    });
  }

  // BCC / XOR-8
  let xorVal = 0;
  let sumVal = 0;
  for (const b of bytes) {
    xorVal ^= b;
    sumVal += b;
  }

  const sum8 = sumVal & 0xff;
  const lrc = (-sumVal) & 0xff;
  const invSum8 = ~sumVal & 0xff;
  const sum16 = sumVal & 0xffff;

  results.push(
    {
      id: 'bcc-xor8',
      name: 'BCC / XOR-8 (异或校验)',
      category: 'sum',
      byteLength: 1,
      value: xorVal,
      ...valueToBytes(xorVal, 1),
      description: 'NMEA-0183 / 自定义蓝牙串口协议最常用',
    },
    {
      id: 'sum8',
      name: 'SUM-8 (累加和低8位)',
      category: 'sum',
      byteLength: 1,
      value: sum8,
      ...valueToBytes(sum8, 1),
      description: '所有字节求和取低 8 位 (Sum & 0xFF)',
    },
    {
      id: 'lrc-twos',
      name: 'LRC / 补码校验 (-Sum & 0xFF)',
      category: 'sum',
      byteLength: 1,
      value: lrc,
      ...valueToBytes(lrc, 1),
      description: 'Modbus ASCII / Intel HEX 校验 (整帧求和低 8 位为 0)',
    },
    {
      id: 'sum8-ones',
      name: 'SUM-8 反码校验 (~Sum & 0xFF)',
      category: 'sum',
      byteLength: 1,
      value: invSum8,
      ...valueToBytes(invSum8, 1),
      description: '累加和按位取反 (常见于红外/串口模块)',
    },
    {
      id: 'sum16',
      name: 'SUM-16 (累加和低16位)',
      category: 'sum',
      byteLength: 2,
      value: sum16,
      ...valueToBytes(sum16, 2),
      description: '所有字节求和取低 16 位 (Sum & 0xFFFF)',
    }
  );

  return results;
}

export interface VerifyChecksumResult {
  valid: boolean;
  payload: Uint8Array;
  receivedHex: string;
  expectedHex: string;
  error?: string;
}

export function verifyTrailingChecksum(
  fullBytes: Uint8Array,
  algorithmId: string,
  byteOrder: 'LE' | 'BE'
): VerifyChecksumResult {
  const sample = computeAllChecksums(new Uint8Array(0)).find((r) => r.id === algorithmId);
  if (!sample) {
    return {
      valid: false,
      payload: new Uint8Array(0),
      receivedHex: '',
      expectedHex: '',
      error: '未知的校验算法',
    };
  }

  const len = sample.byteLength;
  if (fullBytes.length <= len) {
    return {
      valid: false,
      payload: new Uint8Array(0),
      receivedHex: '',
      expectedHex: '',
      error: `数据长度不足（至少需要 ${len + 1} 字节才能分离尾部 ${len} 字节校验码）`,
    };
  }

  const payload = fullBytes.slice(0, fullBytes.length - len);
  const received = fullBytes.slice(fullBytes.length - len);
  const computed = computeAllChecksums(payload).find((r) => r.id === algorithmId)!;
  const expected = byteOrder === 'LE' ? computed.bytesLE : computed.bytesBE;

  const toHex = (arr: Uint8Array) =>
    Array.from(arr, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

  const valid = received.every((b, idx) => b === expected[idx]);
  return {
    valid,
    payload,
    receivedHex: toHex(received),
    expectedHex: toHex(expected),
  };
}
