import React, { useCallback, useEffect, useState } from 'react';
import {
  Binary,
  Cpu,
  GitCompare,
  Moon,
  Pin,
  PinOff,
  Radio,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { formatHex, parseHex } from './core/byteStream';
import { PacketConverter } from './components/PacketConverter';
import { NumberBaseConverter } from './components/NumberBaseConverter';
import { ChecksumTool } from './components/ChecksumTool';
import { BitwiseAndDiffTool, SavedFrame } from './components/BitwiseAndDiffTool';

type TabId = 'packet' | 'radix' | 'checksum' | 'diff';

const STORAGE_KEY_FRAMES = 'byteforge_saved_frames_v1';
const STORAGE_KEY_THEME = 'byteforge_theme_v1';

const DEFAULT_SAVED_FRAMES: SavedFrame[] = [
  {
    id: 'preset-modbus-read',
    name: 'Modbus RTU 读保持寄存器 (0x03)',
    hex: '01 03 00 00 00 02 C4 0B',
    note: '站号 01，起始地址 0x0000，数量 2，末尾 CRC16 LE',
  },
  {
    id: 'preset-ble-cccd',
    name: 'BLE CCCD 开启 Notify',
    hex: '01 00',
    note: '写入 0x2902 描述符开启特征值通知',
  },
  {
    id: 'preset-at-baud',
    name: '串口 AT 查询波特率',
    hex: '41 54 2B 42 41 55 44 3F 0D 0A',
    note: 'AT+BAUD?\\r\\n',
  },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('packet');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [isMac, setIsMac] = useState(false);

  // Shared packet state between PacketConverter and ChecksumTool
  const [packetBytes, setPacketBytes] = useState<Uint8Array>(
    () => parseHex('AA 55 04 41 CC 00 00 7F').bytes
  );
  const [checksumSyncToken, setChecksumSyncToken] = useState(0);

  const [savedFrames, setSavedFrames] = useState<SavedFrame[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_FRAMES);
      if (raw) return JSON.parse(raw) as SavedFrame[];
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SAVED_FRAMES;
  });

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_FRAMES, JSON.stringify(savedFrames));
  }, [savedFrames]);

  useEffect(() => {
    window.byteforgeAPI?.getPlatform().then((p) => setIsMac(p === 'darwin')).catch(() => {});
    window.byteforgeAPI?.getAlwaysOnTop().then((v) => setAlwaysOnTop(v)).catch(() => {});
  }, []);

  const toggleAlwaysOnTop = useCallback(async () => {
    const next = !alwaysOnTop;
    if (window.byteforgeAPI?.setAlwaysOnTop) {
      const actual = await window.byteforgeAPI.setAlwaysOnTop(next);
      setAlwaysOnTop(actual);
      showToast(actual ? '窗口已置顶（方便对照串口/蓝牙调试助手）' : '已取消窗口置顶');
    } else {
      setAlwaysOnTop(next);
      showToast('置顶功能需在 Electron 桌面客户端中使用');
    }
  }, [alwaysOnTop, showToast]);

  // Global keyboard shortcuts: Cmd/Ctrl + 1..4 switch tabs, Cmd/Ctrl + T toggle pin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === '1') {
        e.preventDefault();
        setActiveTab('packet');
      } else if (e.key === '2') {
        e.preventDefault();
        setActiveTab('radix');
      } else if (e.key === '3') {
        e.preventDefault();
        setActiveTab('checksum');
      } else if (e.key === '4') {
        e.preventDefault();
        setActiveTab('diff');
      } else if (e.key.toLowerCase() === 't' && e.shiftKey) {
        e.preventDefault();
        toggleAlwaysOnTop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleAlwaysOnTop]);

  const handleSendToChecksum = (bytes: Uint8Array) => {
    setPacketBytes(bytes);
    setChecksumSyncToken((t) => t + 1);
    setActiveTab('checksum');
    showToast(`已将 ${bytes.length} 字节送入校验计算器`);
  };

  const handleSavePreset = (name: string, bytes: Uint8Array) => {
    const item: SavedFrame = {
      id: `frame-${Date.now()}`,
      name,
      hex: formatHex(bytes),
    };
    setSavedFrames((prev) => [item, ...prev]);
  };

  const handleAddFrame = (name: string, hex: string, note: string) => {
    setSavedFrames((prev) => [
      { id: `frame-${Date.now()}`, name, hex, note },
      ...prev,
    ]);
  };

  const handleDeleteFrame = (id: string) => {
    setSavedFrames((prev) => prev.filter((item) => item.id !== id));
    showToast('已删除收藏帧');
  };

  const handleLoadFrame = (bytes: Uint8Array) => {
    setPacketBytes(bytes);
    setActiveTab('packet');
    showToast(`已载入 ${bytes.length} 字节报文`);
  };

  return (
    <div className="app-shell">
      <header className={`topbar ${isMac ? 'is-mac' : ''}`}>
        <div className="topbar-left">
          <div className="brand">
            <span className="brand-badge">
              <Radio size={14} />
            </span>
            <span>ByteForge</span>
            <span className="brand-sub">BLE / UART</span>
          </div>
        </div>

        <nav className="topbar-center">
          <div className="nav-tabs">
            <button
              className={`nav-tab ${activeTab === 'packet' ? 'active' : ''}`}
              onClick={() => setActiveTab('packet')}
            >
              <Binary size={14} />
              字节流转换
              <span className="nav-kbd mono">1</span>
            </button>
            <button
              className={`nav-tab ${activeTab === 'radix' ? 'active' : ''}`}
              onClick={() => setActiveTab('radix')}
            >
              <Cpu size={14} />
              多进制 / 浮点端序
              <span className="nav-kbd mono">2</span>
            </button>
            <button
              className={`nav-tab ${activeTab === 'checksum' ? 'active' : ''}`}
              onClick={() => setActiveTab('checksum')}
            >
              <ShieldCheck size={14} />
              CRC / 校验码
              <span className="nav-kbd mono">3</span>
            </button>
            <button
              className={`nav-tab ${activeTab === 'diff' ? 'active' : ''}`}
              onClick={() => setActiveTab('diff')}
            >
              <GitCompare size={14} />
              帧对比 / 位运算
              <span className="nav-kbd mono">4</span>
            </button>
          </div>
        </nav>

        <div className="topbar-right">
          <button
            className={`icon-btn ${alwaysOnTop ? 'active' : ''}`}
            onClick={toggleAlwaysOnTop}
            title="窗口置顶 (Cmd/Ctrl+Shift+T)"
          >
            {alwaysOnTop ? <Pin size={13} /> : <PinOff size={13} />}
            {alwaysOnTop ? '已置顶' : '置顶'}
          </button>
          <button
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title="切换浅色/深色主题"
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          </button>
        </div>
      </header>

      <main className="main-content">
        {activeTab === 'packet' && (
          <PacketConverter
            bytes={packetBytes}
            onBytesChange={setPacketBytes}
            onSendToChecksum={handleSendToChecksum}
            onSavePreset={handleSavePreset}
            onNotify={showToast}
          />
        )}
        {activeTab === 'radix' && <NumberBaseConverter onNotify={showToast} />}
        {activeTab === 'checksum' && (
          <ChecksumTool
            initialBytes={packetBytes}
            syncToken={checksumSyncToken}
            onNotify={showToast}
          />
        )}
        {activeTab === 'diff' && (
          <BitwiseAndDiffTool
            savedFrames={savedFrames}
            onLoadFrame={handleLoadFrame}
            onDeleteFrame={handleDeleteFrame}
            onAddFrame={handleAddFrame}
            onNotify={showToast}
          />
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
