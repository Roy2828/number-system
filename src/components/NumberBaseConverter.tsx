import React, { useEffect, useMemo, useState } from 'react';
import { Copy, RotateCcw } from 'lucide-react';
import { formatHex, parseHex } from '../core/byteStream';
import {
  BitWidth,
  decodeBytesAsTypes,
  encodeFloat32,
  encodeFloat64,
  formatNumberViews,
  maskToWidth,
  parseNumberInput,
  Radix,
  toggleBit,
} from '../core/numberBase';
import { copyToClipboard } from '../utils/clipboard';

interface NumberBaseConverterProps {
  onNotify: (msg: string) => void;
}

type InputKey = 'hex' | 'decUnsigned' | 'decSigned' | 'oct' | 'bin';

export const NumberBaseConverter: React.FC<NumberBaseConverterProps> = ({ onNotify }) => {
  const [width, setWidth] = useState<BitWidth>(32);
  const [value, setValue] = useState<bigint>(0x1a2b3c4dn);
  const [activeKey, setActiveKey] = useState<InputKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  const views = useMemo(() => formatNumberViews(value, width), [value, width]);

  const [drafts, setDrafts] = useState<Record<InputKey, string>>({
    hex: views.hex,
    decUnsigned: views.decUnsigned,
    decSigned: views.decSigned,
    oct: views.oct,
    bin: views.binGrouped,
  });

  useEffect(() => {
    setDrafts((prev) => ({
      hex: activeKey === 'hex' ? prev.hex : views.hexGrouped,
      decUnsigned: activeKey === 'decUnsigned' ? prev.decUnsigned : views.decUnsigned,
      decSigned: activeKey === 'decSigned' ? prev.decSigned : views.decSigned,
      oct: activeKey === 'oct' ? prev.oct : views.oct,
      bin: activeKey === 'bin' ? prev.bin : views.binGrouped,
    }));
  }, [views, activeKey]);

  const handleInput = (key: InputKey, raw: string, radix: Radix) => {
    setActiveKey(key);
    setDrafts((prev) => ({ ...prev, [key]: raw }));
    const parsed = parseNumberInput(raw, radix, width);
    setError(parsed.error);
    if (parsed.value !== null) {
      setValue(parsed.value);
    }
  };

  const applyValue = (next: bigint) => {
    setActiveKey(null);
    setError(null);
    setValue(maskToWidth(next, width));
  };

  const handleWidthChange = (nextWidth: BitWidth) => {
    setActiveKey(null);
    setError(null);
    setWidth(nextWidth);
    setValue((prev) => maskToWidth(prev, nextWidth));
  };

  // Multi-type HEX memory decoder
  const [memHex, setMemHex] = useState('41 CC 00 00');
  const memParsed = useMemo(() => parseHex(memHex), [memHex]);
  const memDecoded = useMemo(() => decodeBytesAsTypes(memParsed.bytes), [memParsed.bytes]);

  // Float encoder
  const [floatText, setFloatText] = useState('25.5');
  const floatVal = Number(floatText);
  const floatValid = floatText.trim() !== '' && !Number.isNaN(floatVal);
  const f32Encoded = useMemo(() => (floatValid ? encodeFloat32(floatVal) : null), [floatValid, floatVal]);
  const f64Encoded = useMemo(() => (floatValid ? encodeFloat64(floatVal) : null), [floatValid, floatVal]);

  const copy = async (txt: string, label: string) => {
    await copyToClipboard(txt);
    onNotify(`已复制 ${label}`);
  };

  // Group bits into 4-bit nibbles from MSB to LSB
  const nibbles = useMemo(() => {
    const groups: { startBit: number; bits: { bitIndex: number; bit: 0 | 1 }[] }[] = [];
    const total = views.bitCount;
    for (let i = 0; i < total; i += 4) {
      const slice = views.bits.slice(i, i + 4).map((bit, offset) => ({
        bitIndex: total - 1 - (i + offset),
        bit,
      }));
      groups.push({ startBit: total - 1 - i, bits: slice });
    }
    return groups;
  }, [views.bits, views.bitCount]);

  return (
    <div className="workspace-stack">
      {/* Single Number Base Converter */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <span className="card-title">多进制数值 & 寄存器位宽转换</span>
            <div className="seg-group">
              {(['auto', 8, 16, 32, 64] as BitWidth[]).map((w) => (
                <button
                  key={String(w)}
                  className={`seg-btn ${width === w ? 'active' : ''}`}
                  onClick={() => handleWidthChange(w)}
                >
                  {w === 'auto' ? '任意精度' : `${w}-bit`}
                </button>
              ))}
            </div>
          </div>

          <div className="toolbar-group">
            <button className="btn btn-sm mono" onClick={() => applyValue(value << 1n)}>
              &lt;&lt; 1
            </button>
            <button className="btn btn-sm mono" onClick={() => applyValue(value >> 1n)}>
              &gt;&gt; 1
            </button>
            <button
              className="btn btn-sm mono"
              onClick={() => applyValue(~value)}
              disabled={width === 'auto'}
              title="按位取反（需固定位宽）"
            >
              ~NOT
            </button>
            <button className="btn btn-sm mono" onClick={() => applyValue(value + 1n)}>
              +1
            </button>
            <button className="btn btn-sm mono" onClick={() => applyValue(value - 1n)}>
              -1
            </button>
            <button className="btn btn-sm" onClick={() => applyValue(0n)}>
              <RotateCcw size={12} /> 清零
            </button>
          </div>
        </div>

        {error && (
          <div className="banner banner-error" style={{ marginBottom: 10 }}>
            {error}
          </div>
        )}

        <div className="grid-2" style={{ gap: 10 }}>
          <div>
            <div className="toolbar" style={{ marginBottom: 4 }}>
              <span className="tag tag-hex mono">HEX (16进制)</span>
              <button className="btn btn-sm btn-ghost" onClick={() => copy(views.hex, 'HEX')}>
                <Copy size={12} /> 0x{views.hex}
              </button>
            </div>
            <input
              className="field-input mono"
              value={drafts.hex}
              onFocus={() => setActiveKey('hex')}
              onBlur={() => setActiveKey(null)}
              onChange={(e) => handleInput('hex', e.target.value, 16)}
              spellCheck={false}
            />
          </div>

          <div>
            <div className="toolbar" style={{ marginBottom: 4 }}>
              <span className="tag tag-dec mono">DEC 无符号 (Unsigned)</span>
              <button className="btn btn-sm btn-ghost" onClick={() => copy(views.decUnsigned, '无符号十进制')}>
                <Copy size={12} /> 复制
              </button>
            </div>
            <input
              className="field-input mono"
              value={drafts.decUnsigned}
              onFocus={() => setActiveKey('decUnsigned')}
              onBlur={() => setActiveKey(null)}
              onChange={(e) => handleInput('decUnsigned', e.target.value, 10)}
              spellCheck={false}
            />
          </div>

          <div>
            <div className="toolbar" style={{ marginBottom: 4 }}>
              <span className="tag tag-dec mono">DEC 有符号 (补码 Signed)</span>
              <button className="btn btn-sm btn-ghost" onClick={() => copy(views.decSigned, '有符号十进制')}>
                <Copy size={12} /> 复制
              </button>
            </div>
            <input
              className="field-input mono"
              value={drafts.decSigned}
              onFocus={() => setActiveKey('decSigned')}
              onBlur={() => setActiveKey(null)}
              onChange={(e) => handleInput('decSigned', e.target.value, 10)}
              spellCheck={false}
            />
          </div>

          <div>
            <div className="toolbar" style={{ marginBottom: 4 }}>
              <span className="tag tag-neutral mono">OCT (8进制)</span>
              <button className="btn btn-sm btn-ghost" onClick={() => copy(views.oct, '八进制')}>
                <Copy size={12} /> 复制
              </button>
            </div>
            <input
              className="field-input mono"
              value={drafts.oct}
              onFocus={() => setActiveKey('oct')}
              onBlur={() => setActiveKey(null)}
              onChange={(e) => handleInput('oct', e.target.value, 8)}
              spellCheck={false}
            />
          </div>
        </div>

        <div style={{ marginTop: 10 }}>
          <div className="toolbar" style={{ marginBottom: 4 }}>
            <span className="tag tag-bin mono">BIN (2进制)</span>
            <div className="toolbar-group">
              <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                大端 BE: <strong style={{ color: 'var(--accent-hex)' }}>{formatHex(views.bytesBE)}</strong> · 小端 LE:{' '}
                <strong style={{ color: 'var(--accent-ascii)' }}>{formatHex(views.bytesLE)}</strong>
              </span>
              <button className="btn btn-sm btn-ghost" onClick={() => copy(views.bin, '二进制')}>
                <Copy size={12} /> 复制
              </button>
            </div>
          </div>
          <input
            className="field-input mono"
            value={drafts.bin}
            onFocus={() => setActiveKey('bin')}
            onBlur={() => setActiveKey(null)}
            onChange={(e) => handleInput('bin', e.target.value, 2)}
            spellCheck={false}
          />
        </div>

        {/* Interactive Bit Toggle Grid */}
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <span className="card-title">交互式寄存器位开关 (点击任意 Bit 翻转 0/1，用于调试控制字/状态标志)</span>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              显示 {views.bitCount} 位 (Bit {views.bitCount - 1} → Bit 0)
            </span>
          </div>
          <div className="bit-groups">
            {nibbles.map((nibble) => (
              <div key={nibble.startBit} className="bit-nibble">
                <div className="bit-nibble-head mono">
                  <span>b{nibble.startBit}</span>
                  <span>b{Math.max(0, nibble.startBit - 3)}</span>
                </div>
                <div className="bit-nibble-row">
                  {nibble.bits.map(({ bitIndex, bit }) => (
                    <button
                      key={bitIndex}
                      className={`bit-btn mono ${bit === 1 ? 'is-one' : ''}`}
                      onClick={() => {
                        setActiveKey(null);
                        setValue((prev) => toggleBit(prev, bitIndex, width));
                      }}
                      title={`Bit ${bitIndex} (掩码 0x${(1n << BigInt(bitIndex)).toString(16).toUpperCase()})`}
                    >
                      {bit}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Multi-Type HEX Memory Decoder & IEEE 754 Float Encoder */}
      <div className="grid-2">
        {/* HEX -> Multi-type Decoder */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <span className="tag tag-hex mono">HEX → 数值</span>
              <span className="card-title">多字节端序解码器 (1~8 字节)</span>
            </div>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {memParsed.bytes.length} Bytes
            </span>
          </div>
          <input
            className={`field-input mono ${memParsed.error ? 'has-error' : ''}`}
            value={memHex}
            onChange={(e) => setMemHex(e.target.value)}
            placeholder="输入 1~8 字节 HEX，如 41 CC 00 00 或 01 02 03 04"
            spellCheck={false}
          />
          {memParsed.error && (
            <div className="banner banner-error" style={{ marginTop: 8 }}>
              {memParsed.error}
            </div>
          )}

          <table className="data-table" style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th>数据类型</th>
                <th>大端 (BE / ABCD)</th>
                <th>小端 (LE / DCBA)</th>
              </tr>
            </thead>
            <tbody className="mono">
              <tr>
                <td>UInt8 / Int8 (首字节)</td>
                <td>{memDecoded.u8 ?? '—'}</td>
                <td>{memDecoded.i8 ?? '—'}</td>
              </tr>
              <tr>
                <td>UInt16 (2B)</td>
                <td>{memDecoded.u16BE ?? '—'}</td>
                <td>{memDecoded.u16LE ?? '—'}</td>
              </tr>
              <tr>
                <td>Int16 (2B)</td>
                <td>{memDecoded.i16BE ?? '—'}</td>
                <td>{memDecoded.i16LE ?? '—'}</td>
              </tr>
              <tr>
                <td>UInt32 (4B)</td>
                <td>{memDecoded.u32BE ?? '—'}</td>
                <td>{memDecoded.u32LE ?? '—'}</td>
              </tr>
              <tr>
                <td>Int32 (4B)</td>
                <td>{memDecoded.i32BE ?? '—'}</td>
                <td>{memDecoded.i32LE ?? '—'}</td>
              </tr>
              <tr>
                <td>Float32 IEEE-754 (4B)</td>
                <td style={{ color: 'var(--accent-dec)' }}>
                  {memDecoded.f32BE !== undefined ? Number(memDecoded.f32BE.toPrecision(7)) : '—'}
                </td>
                <td style={{ color: 'var(--accent-dec)' }}>
                  {memDecoded.f32LE !== undefined ? Number(memDecoded.f32LE.toPrecision(7)) : '—'}
                </td>
              </tr>
              <tr>
                <td>Float32 Modbus (CDAB / BADC)</td>
                <td>{memDecoded.f32CDAB !== undefined ? Number(memDecoded.f32CDAB.toPrecision(7)) : '—'}</td>
                <td>{memDecoded.f32BADC !== undefined ? Number(memDecoded.f32BADC.toPrecision(7)) : '—'}</td>
              </tr>
              <tr>
                <td>Float64 IEEE-754 (8B)</td>
                <td>{memDecoded.f64BE !== undefined ? memDecoded.f64BE : '—'}</td>
                <td>{memDecoded.f64LE !== undefined ? memDecoded.f64LE : '—'}</td>
              </tr>
              <tr>
                <td>UInt64 (8B)</td>
                <td>{memDecoded.u64BE ?? '—'}</td>
                <td>{memDecoded.u64LE ?? '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Float -> IEEE 754 HEX Encoder */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <span className="tag tag-dec mono">IEEE 754</span>
              <span className="card-title">浮点数 → HEX 字节序编码器</span>
            </div>
          </div>

          <input
            className={`field-input mono ${!floatValid ? 'has-error' : ''}`}
            value={floatText}
            onChange={(e) => setFloatText(e.target.value)}
            placeholder="输入十进制浮点数，如 25.5, -3.14159, 0.001"
            spellCheck={false}
          />

          {f32Encoded && f64Encoded ? (
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="kv-grid">
                {[
                  ['Float32 大端 (ABCD)', formatHex(f32Encoded.be)],
                  ['Float32 小端 (DCBA)', formatHex(f32Encoded.le)],
                  ['Modbus 字交换 (CDAB)', formatHex(f32Encoded.cdab)],
                  ['Modbus 字节交换 (BADC)', formatHex(f32Encoded.badc)],
                  ['Float64 大端 (BE)', formatHex(f64Encoded.be)],
                  ['Float64 小端 (LE)', formatHex(f64Encoded.le)],
                ].map(([label, hexVal]) => (
                  <div className="kv-tile" key={label}>
                    <div className="kv-label">
                      <span>{label}</span>
                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ height: 18, padding: '0 4px' }}
                        onClick={() => copy(hexVal, label)}
                      >
                        <Copy size={11} />
                      </button>
                    </div>
                    <div className="kv-value mono" style={{ color: 'var(--accent-hex)', fontSize: 12.5 }}>
                      {hexVal}
                    </div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  padding: '9px 10px',
                  borderRadius: 7,
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Float32 位域拆解 (Sign · Exponent · Mantissa)
                </div>
                <div className="mono" style={{ fontSize: 12.5, wordBreak: 'break-all' }}>
                  <span style={{ color: 'var(--accent-crc)', fontWeight: 700 }}>{f32Encoded.bits32[0]}</span>{' '}
                  <span style={{ color: 'var(--accent-dec)', fontWeight: 700 }}>{f32Encoded.bits32.slice(1, 9)}</span>{' '}
                  <span style={{ color: 'var(--accent-bin)' }}>{f32Encoded.bits32.slice(9)}</span>
                </div>
                <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--text-secondary)' }} className="mono">
                  符号位 S={f32Encoded.sign} ({f32Encoded.sign === 0 ? '+' : '-'}) · 阶码 E={f32Encoded.exponentRaw} (2^
                  {f32Encoded.exponentUnbiased}) · 尾数 M={f32Encoded.mantissaHex}
                </div>
              </div>
            </div>
          ) : (
            <div className="banner banner-error" style={{ marginTop: 10 }}>
              请输入有效的十进制浮点数
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
