export type HexSeparator = 'space' | 'none' | 'comma0x' | 'colon' | 'hyphen';
export type BitOrder = 'msb' | 'lsb';
export type CodeArrayStyle = 'c' | 'python' | 'js' | 'rust';

export interface ParseResult {
  bytes: Uint8Array;
  error: string | null;
  warning: string | null;
}

export function parseHex(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { bytes: new Uint8Array(0), error: null, warning: null };
  }

  // Strip common code wrappers like { }, [ ], ( ), ;, and C/JS hex prefixes 0x / 0X
  const cleaned = trimmed
    .replace(/[\{\}\[\]\(\);]/g, ' ')
    .replace(/0[xX]/g, ' ')
    .replace(/[,:\-_|\t\r\n]+/g, ' ')
    .trim();

  if (!cleaned) {
    return { bytes: new Uint8Array(0), error: null, warning: null };
  }

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const bytes: number[] = [];
  let warning: string | null = null;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!/^[0-9a-fA-F]+$/.test(token)) {
      return {
        bytes: new Uint8Array(0),
        error: `无效的十六进制片段 "${token}"（仅允许 0-9, A-F 及分隔符）`,
        warning: null,
      };
    }

    if (token.length <= 2) {
      bytes.push(parseInt(token, 16));
    } else {
      let normalized = token;
      if (normalized.length % 2 !== 0) {
        normalized = '0' + normalized;
        warning = `片段 "${token}" 为奇数位，已按前补 0 解析为 ${normalized}`;
      }
      for (let j = 0; j < normalized.length; j += 2) {
        bytes.push(parseInt(normalized.slice(j, j + 2), 16));
      }
    }
  }

  return { bytes: new Uint8Array(bytes), error: null, warning };
}

export function parseAscii(input: string, interpretEscapes = true): ParseResult {
  if (!input) {
    return { bytes: new Uint8Array(0), error: null, warning: null };
  }

  if (!interpretEscapes) {
    return { bytes: new TextEncoder().encode(input), error: null, warning: null };
  }

  const encoder = new TextEncoder();
  const out: number[] = [];

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '\\' && i + 1 < input.length) {
      const next = input[i + 1];
      if (next === 'r') {
        out.push(0x0d);
        i++;
        continue;
      }
      if (next === 'n') {
        out.push(0x0a);
        i++;
        continue;
      }
      if (next === 't') {
        out.push(0x09);
        i++;
        continue;
      }
      if (next === '0') {
        out.push(0x00);
        i++;
        continue;
      }
      if (next === '\\') {
        out.push(0x5c);
        i++;
        continue;
      }
      if ((next === 'x' || next === 'X') && i + 3 < input.length) {
        const hexPair = input.slice(i + 2, i + 4);
        if (/^[0-9a-fA-F]{2}$/.test(hexPair)) {
          out.push(parseInt(hexPair, 16));
          i += 3;
          continue;
        }
      }
    }
    const encoded = encoder.encode(ch);
    for (const b of encoded) {
      out.push(b);
    }
  }

  return { bytes: new Uint8Array(out), error: null, warning: null };
}

export function parseBin(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { bytes: new Uint8Array(0), error: null, warning: null };
  }

  const cleaned = trimmed
    .replace(/0[bB]/g, ' ')
    .replace(/[,:\-_|\t\r\n]+/g, ' ')
    .trim();

  if (!cleaned) {
    return { bytes: new Uint8Array(0), error: null, warning: null };
  }

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const bytes: number[] = [];
  let warning: string | null = null;

  for (const token of tokens) {
    if (!/^[01]+$/.test(token)) {
      return {
        bytes: new Uint8Array(0),
        error: `无效的二进制片段 "${token}"（仅允许 0 和 1）`,
        warning: null,
      };
    }

    if (token.length <= 8) {
      bytes.push(parseInt(token, 2));
    } else {
      let normalized = token;
      const rem = normalized.length % 8;
      if (rem !== 0) {
        normalized = normalized.padStart(normalized.length + (8 - rem), '0');
        warning = `二进制位宽不是 8 的整数倍，已高位补 0 对齐`;
      }
      for (let j = 0; j < normalized.length; j += 8) {
        bytes.push(parseInt(normalized.slice(j, j + 8), 2));
      }
    }
  }

  return { bytes: new Uint8Array(bytes), error: null, warning };
}

export function parseDec(input: string, signed = false): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { bytes: new Uint8Array(0), error: null, warning: null };
  }

  const tokens = trimmed
    .replace(/[\{\}\[\]\(\);]/g, ' ')
    .replace(/[,:\t\r\n]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const bytes: number[] = [];
  for (const token of tokens) {
    if (!/^-?\d+$/.test(token)) {
      return {
        bytes: new Uint8Array(0),
        error: `无效的十进制字节 "${token}"`,
        warning: null,
      };
    }
    const val = Number(token);
    if (signed) {
      if (val < -128 || val > 127) {
        return {
          bytes: new Uint8Array(0),
          error: `有符号字节 "${token}" 超出范围 (-128 ~ 127)`,
          warning: null,
        };
      }
      bytes.push(val & 0xff);
    } else {
      if (val < 0 || val > 255) {
        return {
          bytes: new Uint8Array(0),
          error: `无符号字节 "${token}" 超出范围 (0 ~ 255)`,
          warning: null,
        };
      }
      bytes.push(val);
    }
  }

  return { bytes: new Uint8Array(bytes), error: null, warning: null };
}

export function parseBase64(input: string): ParseResult {
  const cleaned = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!cleaned) {
    return { bytes: new Uint8Array(0), error: null, warning: null };
  }

  const padded =
    cleaned.length % 4 === 0 ? cleaned : cleaned + '='.repeat(4 - (cleaned.length % 4));

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, error: null, warning: null };
  } catch {
    return {
      bytes: new Uint8Array(0),
      error: '无效的 Base64 编码字符串',
      warning: null,
    };
  }
}

export function formatHex(
  bytes: Uint8Array,
  options: { separator?: HexSeparator; uppercase?: boolean } = {}
): string {
  const { separator = 'space', uppercase = true } = options;
  if (bytes.length === 0) return '';

  const toHex = (b: number) => {
    const s = b.toString(16).padStart(2, '0');
    return uppercase ? s.toUpperCase() : s;
  };

  switch (separator) {
    case 'none':
      return Array.from(bytes, toHex).join('');
    case 'comma0x':
      return Array.from(bytes, (b) => `0x${toHex(b)}`).join(', ');
    case 'colon':
      return Array.from(bytes, toHex).join(':');
    case 'hyphen':
      return Array.from(bytes, toHex).join('-');
    case 'space':
    default:
      return Array.from(bytes, toHex).join(' ');
  }
}

export function formatAscii(
  bytes: Uint8Array,
  options: { escapeNonPrintable?: boolean } = {}
): string {
  const { escapeNonPrintable = true } = options;
  let out = '';
  for (const b of bytes) {
    if (b >= 0x20 && b <= 0x7e) {
      const ch = String.fromCharCode(b);
      out += escapeNonPrintable && ch === '\\' ? '\\\\' : ch;
    } else if (!escapeNonPrintable) {
      out += '·';
    } else if (b === 0x0d) {
      out += '\\r';
    } else if (b === 0x0a) {
      out += '\\n';
    } else if (b === 0x09) {
      out += '\\t';
    } else if (b === 0x00) {
      out += '\\0';
    } else {
      out += `\\x${b.toString(16).toUpperCase().padStart(2, '0')}`;
    }
  }
  return out;
}

export function formatUtf8(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return formatAscii(bytes, { escapeNonPrintable: false });
  }
}

export function formatBin(
  bytes: Uint8Array,
  options: { separator?: string; bitOrder?: BitOrder } = {}
): string {
  const { separator = ' ', bitOrder = 'msb' } = options;
  return Array.from(bytes, (b) => {
    const bits = b.toString(2).padStart(8, '0');
    return bitOrder === 'lsb' ? bits.split('').reverse().join('') : bits;
  }).join(separator);
}

export function formatDec(
  bytes: Uint8Array,
  options: { separator?: string; signed?: boolean } = {}
): string {
  const { separator = ' ', signed = false } = options;
  return Array.from(bytes, (b) => {
    const v = signed && b >= 128 ? b - 256 : b;
    return String(v);
  }).join(separator);
}

export function formatBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function formatCodeArray(bytes: Uint8Array, style: CodeArrayStyle): string {
  const hexItems = Array.from(bytes, (b) => `0x${b.toString(16).toUpperCase().padStart(2, '0')}`);
  switch (style) {
    case 'c':
      return `uint8_t frame[${bytes.length}] = { ${hexItems.join(', ')} };`;
    case 'python':
      return `frame = bytes([${hexItems.join(', ')}])`;
    case 'js':
      return `const frame = new Uint8Array([${hexItems.join(', ')}]);`;
    case 'rust':
      return `let frame: [u8; ${bytes.length}] = [${hexItems.join(', ')}];`;
  }
}

export function reverseBytes(bytes: Uint8Array): Uint8Array {
  const copy = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    copy[i] = bytes[bytes.length - 1 - i];
  }
  return copy;
}

export function swapEndianWords(bytes: Uint8Array, wordSize: 2 | 4): Uint8Array {
  const copy = new Uint8Array(bytes);
  for (let i = 0; i + wordSize <= copy.length; i += wordSize) {
    for (let j = 0; j < wordSize / 2; j++) {
      const tmp = copy[i + j];
      copy[i + j] = copy[i + wordSize - 1 - j];
      copy[i + wordSize - 1 - j] = tmp;
    }
  }
  return copy;
}

export function invertBytes(bytes: Uint8Array): Uint8Array {
  const copy = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    copy[i] = ~bytes[i] & 0xff;
  }
  return copy;
}
