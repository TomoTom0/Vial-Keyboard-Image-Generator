
// WebHID スタブ: crkbd (実 def, xz 圧縮) を名乗るフェイクデバイス
const DEF_B64 = "__DEF_B64__";
const defBytes = Uint8Array.from(atob(DEF_B64), (c) => c.charCodeAt(0));
const LAYERS = 4, ROWS = 8, COLS = 6;
const keymapBytes = new Uint8Array(LAYERS * ROWS * COLS * 2);
{
  let o = 0;
  for (let l = 0; l < LAYERS; l++) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const exists = (r % 4 !== 3 || c >= 3); const kc = exists ? 4 + ((r * COLS + c) % 26) : 0;
    keymapBytes[o++] = (kc >> 8) & 0xff; keymapBytes[o++] = kc & 0xff;
  }
}
const listeners = new Set();
function respond(req) {
  const res = new Uint8Array(32);
  const cmd = req[0];
  if (cmd !== 0xfe) res[0] = cmd; // via.c は受信バッファをそのまま返す
  if (cmd === 0xfe) {
    const v = req[1];
    if (v === 0x00) { res[0] = 6; res.set([1,2,3,4,5,6,7,8], 4); }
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
  productName: 'Crkbd',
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
