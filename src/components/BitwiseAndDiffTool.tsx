import React, { useMemo, useState } from 'react';
import { Bookmark, Copy, GitCompare, Play, Trash2 } from 'lucide-react';
import { computeBitwiseOps, diffFrames, extractBitfield } from '../core/bitwiseDiff';
import { formatHex, parseHex } from '../core/byteStream';
import { BitWidth, parseNumberInput } from '../core/numberBase';
import { copyToClipboard } from '../utils/clipboard';

export interface SavedFrame {
  id: string;
  name: string;
  hex: string;
  note?: string;
}

interface BitwiseAndDiffToolProps {
  savedFrames: SavedFrame[];
  onLoadFrame: (bytes: Uint8Array) => void;
  onDeleteFrame: (id: string) => void;
  onAddFrame: (name: string, hex: string, note: string) => void;
  onNotify: (msg: string) => void;
}

export const BitwiseAndDiffTool: React.FC<BitwiseAndDiffToolProps> = ({
  savedFrames,
  onLoadFrame,
  onDeleteFrame,
  onAddFrame,
  onNotify,
}) => {
  // Frame Diff state
  const [frameAHex, setFrameAHex] = useState('AA 55 06 01 10 00 4A 91');
  const [frameBHex, setFrameBHex] = useState('AA 55 06 03 18 00 4A 9B');

  const parsedA = useMemo(() => parseHex(frameAHex), [frameAHex]);
  const parsedB = useMemo(() => parseHex(frameBHex), [frameBHex]);
  const diffs = useMemo(() => diffFrames(parsedA.bytes, parsedB.bytes), [parsedA.bytes, parsedB.bytes]);
  const changedCount = useMemo(() => diffs.filter((d) => d.changed).length, [diffs]);

  // Bitwise Ops & Bitfield Extractor
  const [opWidth, setOpWidth] = useState<BitWidth>(16);
  const [valAHex, setValAHex] = useState('0xA53C');
  const [valBHex, setValBHex] = useState('0x00FF');
  const [shiftBits, setShiftBits] = useState(4);
  const [bfHigh, setBfHigh] = useState(7);
  const [bfLow, setBfLow] = useState(3);

  const numA = useMemo(() => parseNumberInput(valAHex, 16, opWidth), [valAHex, opWidth]);
  const numB = useMemo(() => parseNumberInput(valBHex, 16, opWidth), [valBHex, opWidth]);

  const ops = useMemo(() => {
    if (numA.value === null || numB.value === null) return null;
    return computeBitwiseOps(numA.value, numB.value, shiftBits, opWidth);
  }, [numA.value, numB.value, shiftBits, opWidth]);

  const bitfield = useMemo(() => {
    if (numA.value === null) return null;
    return extractBitfield(numA.value, bfHigh, bfLow);
  }, [numA.value, bfHigh, bfLow]);

  // New preset form
  const [newName, setNewName] = useState('');
  const [newHex, setNewHex] = useState('');
  const [newNote, setNewNote] = useState('');

  const handleAdd = () => {
    const parsed = parseHex(newHex);
    if (!newName.trim() || parsed.error || parsed.bytes.length === 0) {
      onNotify('请输入名称与有效的 HEX 报文');
      return;
    }
    onAddFrame(newName.trim(), formatHex(parsed.bytes), newNote.trim());
    setNewName('');
    setNewHex('');
    setNewNote('');
    onNotify('已添加常用调试帧');
  };

  const fmtHexVal = (v: bigint) => {
    const digits = opWidth === 'auto' ? 8 : opWidth / 4;
    return '0x' + v.toString(16).toUpperCase().padStart(digits, '0');
  };

  const copy = async (txt: string, label: string) => {
    await copyToClipboard(txt);
    onNotify(`已复制 ${label}`);
  };

  return (
    <div className="workspace-stack">
      {/* Frame Diff */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <GitCompare size={15} />
            <span className="card-title">蓝牙 / 串口两帧数据逐字节对比 (逆向分析抓包变化)</span>
            <span className={`tag mono ${changedCount > 0 ? 'tag-crc' : 'tag-bin'}`}>
              共 {diffs.length} 字节 · {changedCount} 处差异
            </span>
          </div>
        </div>

        <div className="grid-2" style={{ marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>基准帧 A (HEX)</div>
            <input
              className={`field-input mono ${parsedA.error ? 'has-error' : ''}`}
              value={frameAHex}
              onChange={(e) => setFrameAHex(e.target.value)}
              spellCheck={false}
            />
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>对比帧 B (HEX)</div>
            <input
              className={`field-input mono ${parsedB.error ? 'has-error' : ''}`}
              value={frameBHex}
              onChange={(e) => setFrameBHex(e.target.value)}
              spellCheck={false}
            />
          </div>
        </div>

        <div className="byte-grid">
          {diffs.map((d) => {
            const hexA = d.byteA !== null ? d.byteA.toString(16).toUpperCase().padStart(2, '0') : '--';
            const hexB = d.byteB !== null ? d.byteB.toString(16).toUpperCase().padStart(2, '0') : '--';
            return (
              <div key={d.index} className={`diff-cell mono ${d.changed ? 'changed' : ''}`}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>[{d.index}]</span>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                  <span style={{ color: 'var(--accent-hex)' }}>{hexA}</span>
                  <span style={{ color: 'var(--text-muted)', margin: '0 3px' }}>→</span>
                  <span style={{ color: d.changed ? 'var(--accent-crc)' : 'var(--accent-bin)' }}>{hexB}</span>
                </div>
                {d.changed && d.flippedBits.length > 0 && (
                  <span style={{ fontSize: 10, color: 'var(--danger-text)' }}>
                    翻位: b{d.flippedBits.join(',')}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bitwise Ops & Bitfield Extractor */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <span className="card-title">位运算计算器 (寄存器掩码调试)</span>
            <div className="seg-group">
              {([8, 16, 32] as BitWidth[]).map((w) => (
                <button
                  key={String(w)}
                  className={`seg-btn ${opWidth === w ? 'active' : ''}`}
                  onClick={() => setOpWidth(w)}
                >
                  {w}-bit
                </button>
              ))}
            </div>
          </div>

          <div className="grid-3" style={{ marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>A (HEX)</div>
              <input
                className="field-input mono"
                value={valAHex}
                onChange={(e) => setValAHex(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>B / 掩码 (HEX)</div>
              <input
                className="field-input mono"
                value={valBHex}
                onChange={(e) => setValBHex(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>移位数 n</div>
              <input
                type="number"
                min={0}
                max={32}
                className="field-input mono"
                value={shiftBits}
                onChange={(e) => setShiftBits(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          {ops ? (
            <div className="kv-grid">
              {(
                [
                  ['A & B (与)', ops.and],
                  ['A | B (或)', ops.or],
                  ['A ^ B (异或)', ops.xor],
                  ['~A (按位取反)', ops.notA],
                  [`A << ${shiftBits}`, ops.shl],
                  [`A >> ${shiftBits}`, ops.shr],
                ] as [string, bigint][]
              ).map(([label, val]) => {
                const hexStr = fmtHexVal(val);
                return (
                  <div className="kv-tile" key={label}>
                    <div className="kv-label">
                      <span>{label}</span>
                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ height: 18, padding: '0 4px' }}
                        onClick={() => copy(hexStr, label)}
                      >
                        <Copy size={11} />
                      </button>
                    </div>
                    <div className="kv-value mono" style={{ color: 'var(--accent-hex)' }}>
                      {hexStr}
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      DEC: {val.toString(10)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="banner banner-error">请输入有效的十六进制数 A 和 B</div>
          )}
        </div>

        {/* Bitfield Extractor */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">协议位域提取器 (从 A 提取 Bit [high : low])</span>
          </div>

          <div className="grid-2" style={{ marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>高位 High Bit (0~31)</div>
              <input
                type="number"
                min={0}
                max={31}
                className="field-input mono"
                value={bfHigh}
                onChange={(e) => setBfHigh(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>低位 Low Bit (0~31)</div>
              <input
                type="number"
                min={0}
                max={31}
                className="field-input mono"
                value={bfLow}
                onChange={(e) => setBfLow(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          {bitfield && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="kv-grid">
                <div className="kv-tile">
                  <span className="kv-label">提取值 (HEX)</span>
                  <span className="kv-value mono" style={{ color: 'var(--accent-hex)' }}>
                    0x{bitfield.extracted.toString(16).toUpperCase()}
                  </span>
                </div>
                <div className="kv-tile">
                  <span className="kv-label">提取值 (DEC)</span>
                  <span className="kv-value mono" style={{ color: 'var(--accent-dec)' }}>
                    {bitfield.extracted.toString(10)}
                  </span>
                </div>
                <div className="kv-tile">
                  <span className="kv-label">提取值 (BIN · {bitfield.bitLength}b)</span>
                  <span className="kv-value mono" style={{ color: 'var(--accent-bin)' }}>
                    {bitfield.extracted.toString(2).padStart(bitfield.bitLength, '0')}
                  </span>
                </div>
              </div>

              <div
                className="toolbar"
                style={{
                  padding: '8px 10px',
                  borderRadius: 7,
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  C 代码表达式：<strong>{bitfield.expression}</strong>
                </span>
                <button
                  className="btn btn-sm"
                  onClick={() => copy(bitfield.expression, '位域提取表达式')}
                >
                  <Copy size={12} /> 复制代码
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Saved Frames Bookmarks */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <Bookmark size={14} />
            <span className="card-title">常用调试报文收藏夹（本地持久化）</span>
            <span className="tag tag-neutral mono">{savedFrames.length} 条</span>
          </div>
        </div>

        <div className="grid-3" style={{ marginBottom: 10 }}>
          <input
            className="field-input"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="指令名称，如：BLE 开启通知"
          />
          <input
            className="field-input mono"
            value={newHex}
            onChange={(e) => setNewHex(e.target.value)}
            placeholder="HEX 字节，如：01 00"
          />
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="field-input"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="备注（可选）"
            />
            <button className="btn btn-primary" onClick={handleAdd}>
              保存
            </button>
          </div>
        </div>

        {savedFrames.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>暂无收藏帧，可在上方添加或在「字节流转换」中一键收藏</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>名称</th>
                <th>HEX 报文</th>
                <th>备注</th>
                <th style={{ textAlign: 'right' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {savedFrames.map((item) => (
                <tr key={item.id}>
                  <td style={{ fontWeight: 600 }}>{item.name}</td>
                  <td className="mono" style={{ color: 'var(--accent-hex)' }}>
                    {item.hex}
                  </td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{item.note || '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      className="btn btn-sm btn-primary"
                      style={{ marginRight: 5 }}
                      onClick={() => onLoadFrame(parseHex(item.hex).bytes)}
                    >
                      <Play size={11} /> 载入解析
                    </button>
                    <button
                      className="btn btn-sm"
                      style={{ marginRight: 5 }}
                      onClick={() => copy(item.hex, item.name)}
                    >
                      <Copy size={11} />
                    </button>
                    <button className="btn btn-sm" onClick={() => onDeleteFrame(item.id)}>
                      <Trash2 size={11} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
