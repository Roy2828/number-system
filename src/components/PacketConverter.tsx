import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  ClipboardPaste,
  Copy,
  FlipHorizontal,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BitOrder,
  CodeArrayStyle,
  formatAscii,
  formatBase64,
  formatBin,
  formatCodeArray,
  formatDec,
  formatHex,
  formatUtf8,
  HexSeparator,
  invertBytes,
  parseAscii,
  parseBase64,
  parseBin,
  parseDec,
  parseHex,
  reverseBytes,
  swapEndianWords,
} from '../core/byteStream';
import { decodeBytesAsTypes } from '../core/numberBase';
import { copyToClipboard, readFromClipboard } from '../utils/clipboard';

type SourceField = 'hex' | 'ascii' | 'bin' | 'dec' | 'base64';

interface PacketConverterProps {
  bytes: Uint8Array;
  onBytesChange: (bytes: Uint8Array) => void;
  onSendToChecksum: (bytes: Uint8Array) => void;
  onSavePreset: (name: string, bytes: Uint8Array) => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_PACKETS = [
  { label: 'Modbus RTU 读寄存器', hex: '01 03 00 00 00 02 C4 0B' },
  { label: 'BLE 心率特征值 (0x2A37)', hex: '16 48 00 84 03' },
  { label: '串口 AT 指令 (CRLF)', hex: '41 54 2B 42 41 55 44 3D 31 31 35 32 30 30 0D 0A' },
  { label: '传感器浮点帧 (25.5°C)', hex: 'AA 55 04 41 CC 00 00 7F' },
];

export const PacketConverter: React.FC<PacketConverterProps> = ({
  bytes,
  onBytesChange,
  onSendToChecksum,
  onSavePreset,
  onNotify,
}) => {
  const [hexSep, setHexSep] = useState<HexSeparator>('space');
  const [uppercase, setUppercase] = useState(true);
  const [escapeAscii, setEscapeAscii] = useState(true);
  const [decSigned, setDecSigned] = useState(false);
  const [bitOrder, setBitOrder] = useState<BitOrder>('msb');
  const [codeStyle, setCodeStyle] = useState<CodeArrayStyle>('c');

  const [activeField, setActiveField] = useState<SourceField | null>(null);
  const [drafts, setDrafts] = useState<Record<SourceField, string>>({
    hex: formatHex(bytes, { separator: 'space', uppercase: true }),
    ascii: formatAscii(bytes, { escapeNonPrintable: true }),
    bin: formatBin(bytes),
    dec: formatDec(bytes),
    base64: formatBase64(bytes),
  });
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  // Byte slice selection for inspector
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null);

  const formatted = useMemo(
    () => ({
      hex: formatHex(bytes, { separator: hexSep, uppercase }),
      ascii: formatAscii(bytes, { escapeNonPrintable: escapeAscii }),
      utf8: formatUtf8(bytes),
      bin: formatBin(bytes, { bitOrder }),
      dec: formatDec(bytes, { signed: decSigned }),
      base64: formatBase64(bytes),
      code: formatCodeArray(bytes, codeStyle),
    }),
    [bytes, hexSep, uppercase, escapeAscii, bitOrder, decSigned, codeStyle]
  );

  useEffect(() => {
    setDrafts((prev) => ({
      hex: activeField === 'hex' ? prev.hex : formatted.hex,
      ascii: activeField === 'ascii' ? prev.ascii : formatted.ascii,
      bin: activeField === 'bin' ? prev.bin : formatted.bin,
      dec: activeField === 'dec' ? prev.dec : formatted.dec,
      base64: activeField === 'base64' ? prev.base64 : formatted.base64,
    }));
  }, [formatted, activeField]);

  useEffect(() => {
    if (bytes.length === 0) {
      setSelStart(null);
      setSelEnd(null);
    } else if (selStart !== null && selStart >= bytes.length) {
      setSelStart(null);
      setSelEnd(null);
    }
  }, [bytes, selStart]);

  const handleFieldChange = (field: SourceField, value: string) => {
    setActiveField(field);
    setDrafts((prev) => ({ ...prev, [field]: value }));

    let parsed;
    switch (field) {
      case 'hex':
        parsed = parseHex(value);
        break;
      case 'ascii':
        parsed = parseAscii(value, escapeAscii);
        break;
      case 'bin':
        parsed = parseBin(value);
        break;
      case 'dec':
        parsed = parseDec(value, decSigned);
        break;
      case 'base64':
        parsed = parseBase64(value);
        break;
    }

    setError(parsed.error);
    setWarning(parsed.warning);
    if (!parsed.error) {
      onBytesChange(parsed.bytes);
    }
  };

  const applyExternalBytes = (nextBytes: Uint8Array, msg?: string) => {
    setActiveField(null);
    setError(null);
    setWarning(null);
    onBytesChange(nextBytes);
    if (msg) onNotify(msg);
  };

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    await copyToClipboard(text);
    onNotify(`已复制 ${label}`);
  };

  const handlePasteHex = async () => {
    const clip = await readFromClipboard();
    if (!clip) return;
    const parsed = parseHex(clip);
    if (!parsed.error) {
      applyExternalBytes(parsed.bytes, `已粘贴 ${parsed.bytes.length} 字节 HEX`);
    } else {
      handleFieldChange('hex', clip);
    }
  };

  const handleByteClick = (index: number, shiftKey: boolean) => {
    if (shiftKey && selStart !== null) {
      setSelEnd(index);
    } else if (selStart === index && selEnd === index) {
      setSelStart(null);
      setSelEnd(null);
    } else {
      setSelStart(index);
      setSelEnd(index);
    }
  };

  const selectedRange = useMemo(() => {
    if (selStart === null || bytes.length === 0) return null;
    const start = Math.min(selStart, selEnd ?? selStart);
    const end = Math.min(bytes.length - 1, Math.max(selStart, selEnd ?? selStart));
    const slice = bytes.slice(start, end + 1);
    return {
      start,
      end,
      slice,
      decoded: decodeBytesAsTypes(slice),
    };
  }, [bytes, selStart, selEnd]);

  const handleQuickSave = () => {
    if (bytes.length === 0) return;
    const label = `调试帧 ${new Date().toLocaleTimeString('zh-CN', { hour12: false })} (${bytes.length}B)`;
    onSavePreset(label, bytes);
    onNotify(`已保存到常用帧：${label}`);
  };

  return (
    <div className="workspace-stack">
      {/* Top Toolbar & Sample Packets */}
      <div className="card">
        <div className="toolbar">
          <div className="toolbar-group">
            <span className="tag tag-hex mono">
              {bytes.length} Bytes / {bytes.length * 8} Bits
            </span>
            <div className="seg-group" title="HEX 字节分隔符">
              {(
                [
                  ['space', '空格'],
                  ['none', '连续'],
                  ['comma0x', '0x,'],
                  ['colon', ':'],
                  ['hyphen', '-'],
                ] as [HexSeparator, string][]
              ).map(([sep, label]) => (
                <button
                  key={sep}
                  className={`seg-btn ${hexSep === sep ? 'active' : ''}`}
                  onClick={() => {
                    setActiveField(null);
                    setHexSep(sep);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              className="btn btn-sm"
              onClick={() => {
                setActiveField(null);
                setUppercase((v) => !v);
              }}
              title="切换 HEX 大小写"
            >
              {uppercase ? 'AA FF' : 'aa ff'}
            </button>
          </div>

          <div className="toolbar-group">
            <button
              className="btn btn-sm"
              onClick={() => applyExternalBytes(reverseBytes(bytes), '已整包反转字节序')}
              disabled={bytes.length < 2}
              title="整包字节倒序"
            >
              <FlipHorizontal size={13} /> 整包反转
            </button>
            <button
              className="btn btn-sm"
              onClick={() => applyExternalBytes(swapEndianWords(bytes, 2), '已按 16-bit 交换字节序')}
              disabled={bytes.length < 2}
              title="每 2 字节互换高低位 (16-bit Endian Swap)"
            >
              <ArrowLeftRight size={13} /> 16位交换
            </button>
            <button
              className="btn btn-sm"
              onClick={() => applyExternalBytes(swapEndianWords(bytes, 4), '已按 32-bit 交换字节序')}
              disabled={bytes.length < 4}
              title="每 4 字节互换高低位 (32-bit Endian Swap)"
            >
              <ArrowLeftRight size={13} /> 32位交换
            </button>
            <button
              className="btn btn-sm"
              onClick={() => applyExternalBytes(invertBytes(bytes), '已对所有字节按位取反')}
              disabled={bytes.length === 0}
            >
              ~取反
            </button>
            <button
              className="btn btn-sm btn-primary"
              onClick={() => onSendToChecksum(bytes)}
              disabled={bytes.length === 0}
            >
              <ShieldCheck size={13} /> 计算 CRC / 校验
            </button>
            <button
              className="btn btn-sm"
              onClick={handleQuickSave}
              disabled={bytes.length === 0}
              title="保存到常用帧收藏夹"
            >
              <BookmarkPlus size={13} /> 收藏
            </button>
            <button
              className="btn btn-sm"
              onClick={() => applyExternalBytes(new Uint8Array(0))}
              disabled={bytes.length === 0}
              title="清空"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="toolbar" style={{ marginTop: 9, paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
          <div className="toolbar-group">
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Sparkles size={12} /> 典型调试报文：
            </span>
            {SAMPLE_PACKETS.map((sample) => (
              <button
                key={sample.label}
                className="btn btn-sm"
                onClick={() => applyExternalBytes(parseHex(sample.hex).bytes, `已载入：${sample.label}`)}
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="banner banner-error">解析错误：{error}</div>}
      {warning && !error && <div className="banner banner-warn">提示：{warning}</div>}

      {/* Primary HEX Input */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <span className="tag tag-hex mono">HEX</span>
            <span className="card-title">十六进制字节流</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              兼容空格 / 0x逗号 / 冒号 / 连续十六进制 / C 数组粘贴
            </span>
          </div>
          <div className="toolbar-group">
            <button className="btn btn-sm" onClick={handlePasteHex}>
              <ClipboardPaste size={12} /> 粘贴
            </button>
            <button className="btn btn-sm" onClick={() => handleCopy(formatted.hex, 'HEX')}>
              <Copy size={12} /> 复制
            </button>
          </div>
        </div>
        <textarea
          className={`field-textarea mono ${error && activeField === 'hex' ? 'has-error' : ''}`}
          value={drafts.hex}
          onFocus={() => setActiveField('hex')}
          onBlur={() => setActiveField(null)}
          onChange={(e) => handleFieldChange('hex', e.target.value)}
          placeholder="例如：AA 55 01 03 00 0A 或 0xAA, 0x55, 0x01..."
          spellCheck={false}
        />
      </div>

      {/* Synchronized Multi-Format Grid */}
      <div className="grid-2">
        {/* ASCII / UTF-8 */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <span className="tag tag-ascii mono">ASCII / UTF-8</span>
              <span className="card-title">字符串 / AT 指令</span>
            </div>
            <div className="toolbar-group">
              <button
                className={`btn btn-sm ${escapeAscii ? 'btn-primary' : ''}`}
                onClick={() => {
                  setActiveField(null);
                  setEscapeAscii((v) => !v);
                }}
                title="开启后将不可见字节转义为 \\r \\n \\x00 便于编辑串口指令"
              >
                转义 \r\n
              </button>
              <button className="btn btn-sm" onClick={() => handleCopy(formatted.ascii, 'ASCII')}>
                <Copy size={12} /> 复制
              </button>
            </div>
          </div>
          <textarea
            className="field-textarea compact mono"
            value={drafts.ascii}
            onFocus={() => setActiveField('ascii')}
            onBlur={() => setActiveField(null)}
            onChange={(e) => handleFieldChange('ascii', e.target.value)}
            placeholder="输入文本或带转义串口指令，如 AT+NAME?\r\n"
            spellCheck={false}
          />
          {bytes.length > 0 && formatted.utf8 !== formatted.ascii && (
            <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
              UTF-8 原始解码：<span className="mono" style={{ color: 'var(--text-primary)' }}>{formatted.utf8}</span>
            </div>
          )}
        </div>

        {/* BIN */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <span className="tag tag-bin mono">BIN</span>
              <span className="card-title">二进制位流 (8-bit)</span>
            </div>
            <div className="toolbar-group">
              <div className="seg-group">
                <button
                  className={`seg-btn ${bitOrder === 'msb' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveField(null);
                    setBitOrder('msb');
                  }}
                >
                  MSB
                </button>
                <button
                  className={`seg-btn ${bitOrder === 'lsb' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveField(null);
                    setBitOrder('lsb');
                  }}
                >
                  LSB
                </button>
              </div>
              <button className="btn btn-sm" onClick={() => handleCopy(formatted.bin, 'BIN')}>
                <Copy size={12} /> 复制
              </button>
            </div>
          </div>
          <textarea
            className={`field-textarea compact mono ${error && activeField === 'bin' ? 'has-error' : ''}`}
            value={drafts.bin}
            onFocus={() => setActiveField('bin')}
            onBlur={() => setActiveField(null)}
            onChange={(e) => handleFieldChange('bin', e.target.value)}
            placeholder="例如：10101010 01010101"
            spellCheck={false}
          />
        </div>

        {/* DEC */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <span className="tag tag-dec mono">DEC</span>
              <span className="card-title">十进制字节数组</span>
            </div>
            <div className="toolbar-group">
              <div className="seg-group">
                <button
                  className={`seg-btn ${!decSigned ? 'active' : ''}`}
                  onClick={() => {
                    setActiveField(null);
                    setDecSigned(false);
                  }}
                >
                  UInt8 (0~255)
                </button>
                <button
                  className={`seg-btn ${decSigned ? 'active' : ''}`}
                  onClick={() => {
                    setActiveField(null);
                    setDecSigned(true);
                  }}
                >
                  Int8 (-128~127)
                </button>
              </div>
              <button className="btn btn-sm" onClick={() => handleCopy(formatted.dec, 'DEC')}>
                <Copy size={12} /> 复制
              </button>
            </div>
          </div>
          <textarea
            className={`field-textarea compact mono ${error && activeField === 'dec' ? 'has-error' : ''}`}
            value={drafts.dec}
            onFocus={() => setActiveField('dec')}
            onBlur={() => setActiveField(null)}
            onChange={(e) => handleFieldChange('dec', e.target.value)}
            placeholder={decSigned ? '例如：-86 85 1 2' : '例如：170 85 1 2'}
            spellCheck={false}
          />
        </div>

        {/* Base64 & Code Snippet */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <span className="tag tag-neutral mono">Base64 & Code</span>
              <span className="card-title">BLE 日志 Base64 / 固件数组</span>
            </div>
            <button className="btn btn-sm" onClick={() => handleCopy(formatted.base64, 'Base64')}>
              <Copy size={12} /> 复制 Base64
            </button>
          </div>
          <input
            className={`field-input mono ${error && activeField === 'base64' ? 'has-error' : ''}`}
            value={drafts.base64}
            onFocus={() => setActiveField('base64')}
            onBlur={() => setActiveField(null)}
            onChange={(e) => handleFieldChange('base64', e.target.value)}
            placeholder="Base64 编码字符串（如移动端 BLE 回调日志）"
            spellCheck={false}
          />

          <div
            style={{
              marginTop: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <div className="seg-group">
              {(
                [
                  ['c', 'C'],
                  ['python', 'Python'],
                  ['js', 'JS/TS'],
                  ['rust', 'Rust'],
                ] as [CodeArrayStyle, string][]
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  className={`seg-btn ${codeStyle === st ? 'active' : ''}`}
                  onClick={() => setCodeStyle(st)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button className="btn btn-sm" onClick={() => handleCopy(formatted.code, '代码数组')}>
              <Copy size={12} /> 复制数组
            </button>
          </div>
          <div
            className="mono"
            style={{
              marginTop: 6,
              padding: '6px 9px',
              borderRadius: 6,
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              fontSize: 11.5,
              color: 'var(--text-secondary)',
              overflowX: 'auto',
              whiteSpace: 'nowrap',
            }}
          >
            {formatted.code}
          </div>
        </div>
      </div>

      {/* Interactive Byte-by-Byte Inspector & Slice Multi-Type Decoder */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <span className="card-title">逐字节透视与片段解码</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              单击选择字节，按住 <kbd className="mono">Shift</kbd> 再点另一字节可选中区间，实时按大端/小端解码为整型或浮点
            </span>
          </div>
          {selectedRange && (
            <button
              className="btn btn-sm"
              onClick={() => {
                setSelStart(null);
                setSelEnd(null);
              }}
            >
              取消选中 ([{selectedRange.start}..{selectedRange.end}])
            </button>
          )}
        </div>

        {bytes.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>输入字节数据后将在此显示逐字节偏移与实时解码</div>
        ) : (
          <>
            <div className="byte-grid">
              {Array.from(bytes).map((b, idx) => {
                const isSelected =
                  selectedRange !== null && idx >= selectedRange.start && idx <= selectedRange.end;
                const asciiChar = b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '·';
                return (
                  <div
                    key={idx}
                    className={`byte-chip ${isSelected ? 'selected' : ''}`}
                    onClick={(e) => handleByteClick(idx, e.shiftKey)}
                    title={`Offset [${idx}] (0x${idx.toString(16).toUpperCase()}) | DEC=${b} | BIN=${b
                      .toString(2)
                      .padStart(8, '0')}`}
                  >
                    <span className="byte-chip-idx mono">[{idx}]</span>
                    <span className="byte-chip-hex mono">{b.toString(16).toUpperCase().padStart(2, '0')}</span>
                    <span className="byte-chip-asc mono">{asciiChar}</span>
                  </div>
                );
              })}
            </div>

            {selectedRange && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                <div className="toolbar" style={{ marginBottom: 8 }}>
                  <div className="toolbar-group">
                    <span className="tag tag-hex mono">
                      区间 [{selectedRange.start}..{selectedRange.end}] · {selectedRange.slice.length} Bytes
                    </span>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {formatHex(selectedRange.slice)}
                    </span>
                  </div>
                  <button
                    className="btn btn-sm"
                    onClick={() => handleCopy(formatHex(selectedRange.slice), '选中片段 HEX')}
                  >
                    <Copy size={12} /> 复制片段
                  </button>
                </div>

                <div className="kv-grid">
                  {selectedRange.slice.length === 1 && (
                    <>
                      <div className="kv-tile">
                        <span className="kv-label">UInt8 / Int8</span>
                        <span className="kv-value mono">
                          {selectedRange.decoded.u8} / {selectedRange.decoded.i8}
                        </span>
                      </div>
                      <div className="kv-tile">
                        <span className="kv-label">Binary (b7..b0)</span>
                        <span className="kv-value mono" style={{ color: 'var(--accent-bin)' }}>
                          {selectedRange.slice[0].toString(2).padStart(8, '0')}
                        </span>
                      </div>
                    </>
                  )}
                  {selectedRange.decoded.u16BE !== undefined && (
                    <>
                      <div className="kv-tile">
                        <span className="kv-label">UInt16 大端 (BE)</span>
                        <span className="kv-value mono">{selectedRange.decoded.u16BE}</span>
                      </div>
                      <div className="kv-tile">
                        <span className="kv-label">UInt16 小端 (LE)</span>
                        <span className="kv-value mono">{selectedRange.decoded.u16LE}</span>
                      </div>
                      <div className="kv-tile">
                        <span className="kv-label">Int16 大端 / 小端</span>
                        <span className="kv-value mono">
                          {selectedRange.decoded.i16BE} / {selectedRange.decoded.i16LE}
                        </span>
                      </div>
                    </>
                  )}
                  {selectedRange.decoded.u32BE !== undefined && (
                    <>
                      <div className="kv-tile">
                        <span className="kv-label">UInt32 BE / LE</span>
                        <span className="kv-value mono">
                          {selectedRange.decoded.u32BE} / {selectedRange.decoded.u32LE}
                        </span>
                      </div>
                      <div className="kv-tile">
                        <span className="kv-label">Int32 BE / LE</span>
                        <span className="kv-value mono">
                          {selectedRange.decoded.i32BE} / {selectedRange.decoded.i32LE}
                        </span>
                      </div>
                      <div className="kv-tile">
                        <span className="kv-label">Float32 大端 (ABCD)</span>
                        <span className="kv-value mono" style={{ color: 'var(--accent-dec)' }}>
                          {Number.isFinite(selectedRange.decoded.f32BE)
                            ? Number(selectedRange.decoded.f32BE?.toPrecision(7))
                            : String(selectedRange.decoded.f32BE)}
                        </span>
                      </div>
                      <div className="kv-tile">
                        <span className="kv-label">Float32 小端 (DCBA)</span>
                        <span className="kv-value mono" style={{ color: 'var(--accent-dec)' }}>
                          {Number.isFinite(selectedRange.decoded.f32LE)
                            ? Number(selectedRange.decoded.f32LE?.toPrecision(7))
                            : String(selectedRange.decoded.f32LE)}
                        </span>
                      </div>
                      <div className="kv-tile">
                        <span className="kv-label">Float32 Modbus CDAB</span>
                        <span className="kv-value mono">
                          {Number.isFinite(selectedRange.decoded.f32CDAB)
                            ? Number(selectedRange.decoded.f32CDAB?.toPrecision(7))
                            : String(selectedRange.decoded.f32CDAB)}
                        </span>
                      </div>
                    </>
                  )}
                  {selectedRange.decoded.f64BE !== undefined && (
                    <div className="kv-tile">
                      <span className="kv-label">Float64 BE / LE</span>
                      <span className="kv-value mono">
                        {selectedRange.decoded.f64BE} / {selectedRange.decoded.f64LE}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
