// WebHID スタブ: KeyClicks w-corne-choc v3 (実 def, xz 圧縮 / 8層 5x14) を名乗るフェイクデバイス
const DEF_B64 = "/Td6WFoAAATm1rRGAgAhARYAAAB0L+Wj4A1eAaBdAAUfvZHr5ffjVTQDgS+XcgCMw3sBlt1NAlo8oWxiYb92prXYPAHz8q6lPGZrc3hYYzouywEgFVb4eglQRgz+UTNseNf3bm5m501VLO0/+8QpGoG2nVSsMCUiuqYu9bMg7xTXm8ldKhkH+xvLvA8iEolU+KobMKWONHXZxpUpUhWPkwQuj7xuE+JK0XdskNJcIoRVG58j+gxhU+SDA9Fu/I04M5/+YZBBCzyB2w8TglT2p4ybXVvJKGwRrPirHUyYsWOPM4FS4oQUR5UQeVre49PDq94anlzNNCHQPi+uC8A/8dNbCsVj8r77/BzY/K/Wh8GCdcVzPZq36DjpT0ioOFU/eLAMTdWH1wwUD+9Y4h3Rhq2Trt/4GidcoTZw/WcYGiatzoqSLG7QuvtbDkojK5a0oJeTO9dGr5h0xaAvWs2cZ9MvybfpiiVZUQ+sDpKs9pHssSVTOtUkHZj6hhEQjwHx/p0nB6Qj9ZbChWhL8adAcL6+xzji9/FpNOLskWp61FUZaSEqFQ36ASh9EUpTMkc8x4qgUd0l3tH0ZEEmH7JAACSfcwEOA5EWAAG8A98aAABq8nuGscRn+wIAAAAABFla";
const KEYMAP_B64 = "AAAABQAGAAcACAAJAAoAAAAMAA0ADgAPABAAEQAAABMAFAAVABYAFwAYAAAAGgAbABwAHQAEAAUAAAAHAAgACQAKAAsADAAAAA4ADwAQABEAEgATAAAAAAAAAAAAGAAZABoAAAAAAAAAAAAFAAYABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFAAYABwAIAAkACgAAAAwADQAOAA8AEAARAAAAEwAUABUAFgAXABgAAAAaABsAHAAdAAQABQAAAAcACAAJAAoACwAMAAAADgAPABAAEQASABMAAAAAAAAAAAAYABkAGgAAAAAAAAAAAAUABgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUABgAHAAgACQAKAAAADAANAA4ADwAQABEAAAATABQAFQAWABcAGAAAABoAGwAcAB0ABAAFAAAABwAIAAkACgALAAwAAAAOAA8AEAARABIAEwAAAAAAAAAAABgAGQAaAAAAAAAAAAAABQAGAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQAGAAcACAAJAAoAAAAMAA0ADgAPABAAEQAAABMAFAAVABYAFwAYAAAAGgAbABwAHQAEAAUAAAAHAAgACQAKAAsADAAAAA4ADwAQABEAEgATAAAAAAAAAAAAGAAZABoAAAAAAAAAAAAFAAYABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFAAYABwAIAAkACgAAAAwADQAOAA8AEAARAAAAEwAUABUAFgAXABgAAAAaABsAHAAdAAQABQAAAAcACAAJAAoACwAMAAAADgAPABAAEQASABMAAAAAAAAAAAAYABkAGgAAAAAAAAAAAAUABgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUABgAHAAgACQAKAAAADAANAA4ADwAQABEAAAATABQAFQAWABcAGAAAABoAGwAcAB0ABAAFAAAABwAIAAkACgALAAwAAAAOAA8AEAARABIAEwAAAAAAAAAAABgAGQAaAAAAAAAAAAAABQAGAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQAGAAcACAAJAAoAAAAMAA0ADgAPABAAEQAAABMAFAAVABYAFwAYAAAAGgAbABwAHQAEAAUAAAAHAAgACQAKAAsADAAAAA4ADwAQABEAEgATAAAAAAAAAAAAGAAZABoAAAAAAAAAAAAFAAYABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFAAYABwAIAAkACgAAAAwADQAOAA8AEAARAAAAEwAUABUAFgAXABgAAAAaABsAHAAdAAQABQAAAAcACAAJAAoACwAMAAAADgAPABAAEQASABMAAAAAAAAAAAAYABkAGgAAAAAAAAAAAAUABgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
const defBytes = Uint8Array.from(atob(DEF_B64), (c) => c.charCodeAt(0));
const keymapBytes = Uint8Array.from(atob(KEYMAP_B64), (c) => c.charCodeAt(0));
const LAYERS = 8;
const listeners = new Set();
function respond(req) {
  const res = new Uint8Array(32);
  const cmd = req[0];
  if (cmd !== 0xfe) res[0] = cmd; // via.c は受信バッファをそのまま返す
  if (cmd === 0xfe) {
    const v = req[1];
    if (v === 0x00) { res[0] = 6; res.set([0xfb,0x76,0xae,0x06,0x25,0x41,0x12,0xc9], 4); }
    else if (v === 0x01) { const s = defBytes.length; res[0]=s&0xff; res[1]=(s>>8)&0xff; res[2]=(s>>16)&0xff; res[3]=(s>>24)&0xff; }
    else if (v === 0x02) { const page = req[2] | (req[3]<<8); res.set(defBytes.subarray(page*32, page*32+32)); }
    return res;
  }
  switch (cmd) {
    case 0x01: res[1] = 0; res[2] = 9; break;
    case 0x10: res[1] = LAYERS; break;
    case 0x11: { const off = (req[1]<<8)|req[2]; const size = req[3]; res.set(keymapBytes.subarray(off, off+size), 4); break; }
    case 0x0c: res[1] = 0; break;
    case 0x0d: res[1] = 0; res[2] = 0; break;
  }
  return res;
}
const device = {
  productName: 'w-corne-choc',
  opened: false,
  async open() { this.opened = true; },
  async close() { this.opened = false; },
  addEventListener(type, fn) { if (type === 'inputreport') listeners.add(fn); },
  removeEventListener(type, fn) { listeners.delete(fn); },
  async sendReport(reportId, data) {
    const req = new Uint8Array(data.buffer ?? data);
    const res = respond(req);
    const view = new DataView(res.buffer);
    queueMicrotask(() => { for (const fn of listeners) fn({ data: view, reportId: 0 }); });
  },
};
Object.defineProperty(navigator, 'hid', {
  configurable: true,
  value: {
    requestDevice: async () => [device],
    getDevices: async () => [device],
    addEventListener() {},
    removeEventListener() {},
  },
});
