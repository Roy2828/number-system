export interface ByteForgeAPI {
  getAlwaysOnTop: () => Promise<boolean>;
  setAlwaysOnTop: (value: boolean) => Promise<boolean>;
  writeClipboard: (text: string) => Promise<boolean>;
  readClipboard: () => Promise<string>;
  getPlatform: () => Promise<string>;
}

declare global {
  interface Window {
    byteforgeAPI?: ByteForgeAPI;
  }
}

export {};
