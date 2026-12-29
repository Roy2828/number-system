import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Plus, SlidersHorizontal, XCircle } from 'lucide-react';
import { formatHex, parseAscii, parseHex } from '../core/byteStream';
import {
  computeAllChecksums,
  computeCrc,
  verifyTrailingChecksum,
} from '../core/checksum';
import { copyToClipboard } from '../utils/clipboard';

interface ChecksumToolProps {
  initialBytes: Uint8Array;
  syncToken: number;
  onNotify: (msg: string) => void;
}

export const ChecksumTool: React.FC<ChecksumToolProps> = ({
  initialBytes,
  syncToken,
  onNotify,
}) => {
  const [inputMode, setInputMode] = useState<'hex' | 'ascii'>('hex');
  const [inputText, setInputText] = useState('01 03 00 00 00 02');

  // Trailing verifier state
  const [verifyHex, setVerifyHex] = useState('01 03 00 00 00 02 C4 0B');
  const [verifyAlgo, setVerifyAlgo] = useState('crc16-modbus');
  const [verifyOrder, setVerifyOrder] = useState<'LE' | 'BE'>('LE');

  // Custom CRC state
  const [customWidth, setCustomWidth] = useState<8 | 16 | 32>(16);
  const [customPoly, setCustomPoly] = useState('1021');
  const [customInit, setCustomInit] = useState('FFFF');
  const [customXorOut, setCustomXorOut] = useState('0000');
  const [customRefIn, setCustomRefIn] = useState(false);
  const [customRefOut, setCustomRefOut] = useState(false);

  useEffect(() => {
    if (syncToken > 0 && initialBytes.length > 0) {
      setInputMode('hex');
      setInputText(formatHex(initialBytes));
    }
  }, [syncToken, initialBytes]);

  const parsed = useMemo(() => {
    return inputMode === 'hex' ? parseHex(inputText) : parseAscii(inputText, true);
  }, [inputMode, inputText]);

  const results = useMemo(() => computeAllChecksums(parsed.bytes), [parsed.bytes]);

  const verifyParsed = useMemo(() => parseHex(verifyHex), [verifyHex]);
  const verifyResult = useMemo(() => {
    if (verifyParsed.error || verifyParsed.bytes.length === 0) return null;
    return verifyTrailingChecksum(verifyParsed.bytes, verifyAlgo, verifyOrder);
  }, [verifyParsed, verifyAlgo, verifyOrder]);

  const customResult = useMemo(() => {
    const poly = parseInt(customPoly.replace(/^0x/i, ''), 16);
    const init = parseInt(customInit.replace(/^0x/i, ''), 16);
    const xorOut = parseInt(customXorOut.replace(/^0x/i, ''), 16);
    if (Number.isNaN(poly) || Number.isNaN(init) || Number.isNaN(xorOut)) {
      return null;
    }
    const val = computeCrc(parsed.bytes, {
      width: customWidth,
      poly,
      init,
      refIn: customRefIn,
      refOut: customRefOut,
      xorOut,
    });
    const byteLen = customWidth / 8;
    const be: number[] = [];
    for (let i = byteLen - 1; i >= 0; i--) {
      be.push((val >>> (i * 8)) & 0xff);
    }
    const le = [...be].reverse();
    const toHex = (arr: number[]) =>
      arr.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
    return {
      hexBE: toHex(be),
      hexLE: toHex(le),
    };
  }, [parsed.bytes, customWidth, customPoly, customInit, customXorOut, customRefIn, customRefOut]);

  const copy = async (text: string, label: string) => {
    await copyToClipboard(text);
    onNotify(`已复制 ${label}`);
  };

  const copyAppended = async (checksumHex: string, label: string) => {
    const payloadHex = formatHex(parsed.bytes);
    const combined = payloadHex ? `${payloadHex} ${checksumHex}` : checksumHex;
    await copyToClipboard(combined);
    onNotify(`已复制完整报文 (${label})`);
  };

  return (
    <div className="workspace-stack">
      {/* Payload Input */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <span className="tag tag-crc mono">CHECKSUM / CRC</span>
            <span className="card-title">待校验数据输入</span>
            <span className="tag tag-neutral mono">{parsed.bytes.length} Bytes</span>
          </div>
          <div className="toolbar-group">
            <div className="seg-group">
              <button
                className={`seg-btn ${inputMode === 'hex' ? 'active' : ''}`}
                onClick={() => setInputMode('hex')}
              >
                HEX 字节
              </button>
              <button
                className={`seg-btn ${inputMode === 'ascii' ? 'active' : ''}`}
                onClick={() => setInputMode('ascii')}
              >
                ASCII 文本
              </button>
            </div>
            <button
              className="btn btn-sm"
              onClick={() => {
                setInputMode('ascii');
                setInputText('123456789');
              }}
            >
              标准测试向量 "123456789"
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                setInputMode('hex');
                setInputText('01 03 00 00 00 02');
              }}
            >
              Modbus 示例
            </button>
          </div>
        </div>

        <textarea
          className={`field-textarea compact mono ${parsed.error ? 'has-error' : ''}`}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={inputMode === 'hex' ? '输入 HEX 字节，例如 01 03 00 00 00 02' : '输入 ASCII 文本，例如 123456789'}
          spellCheck={false}
        />
        {parsed.error && (
          <div className="banner banner-error" style={{ marginTop: 8 }}>
            {parsed.error}
          </div>
        )}
      </div>

      {/* Results Table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <span className="card-title">常用蓝牙 / 串口校验算法一览（实时计算）</span>
          </div>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            点击「+大端」或「+小端」可直接复制「原始报文 + 校验码」
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>算法</th>
                <th>大端 (BE 高字节在前)</th>
                <th>小端 (LE 低字节在前)</th>
                <th>说明</th>
                <th style={{ textAlign: 'right' }}>一键拼帧复制</th>
              </tr>
            </thead>
            <tbody>
              {results.map((item) => (
                <tr key={item.id}>
                  <td style={{ fontWeight: 600 }}>{item.name}</td>
                  <td className="mono" style={{ color: 'var(--accent-hex)', fontWeight: 600 }}>
                    <span
                      style={{ cursor: 'pointer' }}
                      onClick={() => copy(item.hexBE, `${item.name} (BE)`)}
                      title="点击复制大端校验值"
                    >
                      {item.hexBE}
                    </span>
                  </td>
                  <td className="mono" style={{ color: 'var(--accent-bin)', fontWeight: 600 }}>
                    <span
                      style={{ cursor: 'pointer' }}
                      onClick={() => copy(item.hexLE, `${item.name} (LE)`)}
                      title="点击复制小端校验值"
                    >
                      {item.hexLE}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{item.description}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      className="btn btn-sm"
                      style={{ marginRight: 5 }}
                      onClick={() => copyAppended(item.hexBE, `${item.name} BE`)}
                    >
                      <Plus size={11} /> 大端
                    </button>
                    {item.byteLength > 1 && (
                      <button
                        className="btn btn-sm"
                        onClick={() => copyAppended(item.hexLE, `${item.name} LE`)}
                      >
                        <Plus size={11} /> 小端
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Split: Trailing Frame Verifier & Custom CRC */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <span className="card-title">完整报文尾部校验验证 (PASS / FAIL)</span>
            </div>
          </div>

          <div className="toolbar" style={{ marginBottom: 8 }}>
            <select
              className="field-select"
              value={verifyAlgo}
              onChange={(e) => setVerifyAlgo(e.target.value)}
            >
              {results.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <div className="seg-group">
              <button
                className={`seg-btn ${verifyOrder === 'LE' ? 'active' : ''}`}
                onClick={() => setVerifyOrder('LE')}
              >
                低字节在前 (LE / Modbus)
              </button>
              <button
                className={`seg-btn ${verifyOrder === 'BE' ? 'active' : ''}`}
                onClick={() => setVerifyOrder('BE')}
              >
                高字节在前 (BE)
              </button>
            </div>
          </div>

          <input
            className="field-input mono"
            value={verifyHex}
            onChange={(e) => setVerifyHex(e.target.value)}
            placeholder="粘贴包含末尾校验字节的完整报文，如 01 03 00 00 00 02 C4 0B"
            spellCheck={false}
          />

          {verifyResult && (
            <div style={{ marginTop: 10 }}>
              {verifyResult.error ? (
                <div className="banner banner-warn">{verifyResult.error}</div>
              ) : verifyResult.valid ? (
                <div className="banner banner-success">
                  <CheckCircle2 size={16} />
                  <span>
                    校验通过 (PASS)！末尾校验值 <strong className="mono">{verifyResult.receivedHex}</strong> 与计算结果一致。
                  </span>
                </div>
              ) : (
                <div className="banner banner-error">
                  <XCircle size={16} />
                  <span>
                    校验失败 (FAIL)：报文尾部为 <strong className="mono">{verifyResult.receivedHex}</strong>，期望应为{' '}
                    <strong className="mono">{verifyResult.expectedHex}</strong>。
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Custom CRC Parameters */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <SlidersHorizontal size={14} />
              <span className="card-title">自定义参数 CRC (私有蓝牙/MCU协议)</span>
            </div>
            <div className="seg-group">
              {([8, 16, 32] as const).map((w) => (
                <button
                  key={w}
                  className={`seg-btn ${customWidth === w ? 'active' : ''}`}
                  onClick={() => setCustomWidth(w)}
                >
                  CRC-{w}
                </button>
              ))}
            </div>
          </div>

          <div className="grid-3" style={{ marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>Poly (HEX)</div>
              <input
                className="field-input mono"
                value={customPoly}
                onChange={(e) => setCustomPoly(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>Init (HEX)</div>
              <input
                className="field-input mono"
                value={customInit}
                onChange={(e) => setCustomInit(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>XorOut (HEX)</div>
              <input
                className="field-input mono"
                value={customXorOut}
                onChange={(e) => setCustomXorOut(e.target.value)}
              />
            </div>
          </div>

          <div className="toolbar" style={{ marginBottom: 10 }}>
            <div className="toolbar-group">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={customRefIn}
                  onChange={(e) => setCustomRefIn(e.target.checked)}
                />
                RefIn (输入反转)
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', marginLeft: 8 }}>
                <input
                  type="checkbox"
                  checked={customRefOut}
                  onChange={(e) => setCustomRefOut(e.target.checked)}
                />
                RefOut (输出反转)
              </label>
            </div>
          </div>

          {customResult ? (
            <div className="kv-grid">
              <div className="kv-tile">
                <div className="kv-label">
                  <span>大端 BE</span>
                  <button
                    className="btn btn-sm btn-ghost"
                    style={{ height: 18, padding: '0 4px' }}
                    onClick={() => copy(customResult.hexBE, '自定义 CRC (BE)')}
                  >
                    <Copy size={11} />
                  </button>
                </div>
                <div className="kv-value mono" style={{ color: 'var(--accent-hex)' }}>
                  {customResult.hexBE}
                </div>
              </div>
              <div className="kv-tile">
                <div className="kv-label">
                  <span>小端 LE</span>
                  <button
                    className="btn btn-sm btn-ghost"
                    style={{ height: 18, padding: '0 4px' }}
                    onClick={() => copy(customResult.hexLE, '自定义 CRC (LE)')}
                  >
                    <Copy size={11} />
                  </button>
                </div>
                <div className="kv-value mono" style={{ color: 'var(--accent-bin)' }}>
                  {customResult.hexLE}
                </div>
              </div>
            </div>
          ) : (
            <div className="banner banner-error">Poly / Init / XorOut 必须为有效十六进制数</div>
          )}
        </div>
      </div>
    </div>
  );
};
