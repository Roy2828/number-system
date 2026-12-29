# ByteForge — 跨平台蓝牙 / 串口进制调试工具

一款基于 **Electron + React + TypeScript + Vite** 构建的跨平台桌面端（macOS / Windows / Linux）进制与字节流调试工具，专为 **蓝牙 (BLE)** 与 **串口 (UART / RS485 / Modbus)** 协议调试设计。

## 核心功能

1. **字节流 / 报文双向转换**
   - `HEX`、`ASCII / UTF-8`（支持 `\r` `\n` `\t` `\x00` 转义）、`BIN`（MSB/LSB）、`DEC`（UInt8 / Int8）、`Base64` 实时同步互转。
   - 宽松 HEX 解析：支持直接粘贴空格、`0xAA, 0x55`、冒号、连续十六进制、C 数组 `{0xAA, 0x55};`。
   - 一键输出 `C / Python / JS / Rust` 字节数组，支持整包反转、16位/32位字节序交换、按位取反。
   - **逐字节透视与片段解码**：单击或 `Shift+单击` 选中报文任意区间，即时按大端/小端解码为整型或 IEEE-754 浮点数。

2. **多进制数值 & 浮点端序解析**
   - 任意精度与 `8 / 16 / 32 / 64-bit` 固定位宽转换，同时显示无符号十进制与有符号补码。
   - **交互式寄存器位开关**：点击任意 Bit 翻转 0/1，方便调试控制字与 BLE 状态标志位。
   - **多类型 HEX 解码器 & IEEE-754 浮点双向编码器**：完整支持 `ABCD (BE)`、`DCBA (LE)`、`CDAB`、`BADC` 四种工业/Modbus 浮点字节序与符号/阶码/尾数拆解。

3. **CRC / 校验码计算与报文验帧**
   - 内置 13 种常用校验：`CRC-16/MODBUS`、`CCITT-FALSE`、`XMODEM`、`KERMIT`、`IBM`、`CRC-8`、`CRC-8/MAXIM`、`CRC-32`、`BCC/XOR-8`、`SUM-8`、`LRC 补码`、`SUM-8 反码`、`SUM-16`。
   - 支持一键拼接大端/小端校验码到原始报文并复制。
   - 支持完整报文尾部校验验证（`PASS / FAIL`）以及自定义 `Poly / Init / XorOut / RefIn / RefOut` CRC 参数。

4. **两帧差异对比 / 位运算 / 常用帧收藏夹**
   - 逐字节对比两帧蓝牙/串口抓包数据，高亮变化字节与翻转 Bit 位置。
   - 位运算（`& | ^ ~ << >>`）与位域提取（自动生成 C 表达式 `((val >> lo) & mask)`）。
   - 本地持久化常用调试帧收藏夹，支持窗口**置顶**（`Cmd/Ctrl+Shift+T`）与深浅主题切换。

## 开发与运行

本项目推荐使用 **Node.js 20+**（目录内含 `.node-version` 指向 Node 22）：

```bash
# 1. 切换 Node 22（若使用 fnm）
fnm use 22

# 2. 安装依赖
npm install

# 3. 启动桌面应用（开发模式热更新）
npm run dev:electron

# 4. 构建并直接启动桌面端
npm start

# 5. 运行核心算法单元测试
npm test
```

## 跨平台打包

```bash
npm run dist:mac     # macOS (.dmg / .zip)
npm run dist:win     # Windows (.exe / portable)
npm run dist:linux   # Linux (AppImage / deb)
```
