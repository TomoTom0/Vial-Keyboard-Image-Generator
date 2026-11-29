// UTF-8 安全な Base64 変換。
// 素の btoa/atob は Latin-1 前提のため、日本語などを含むテキストでは
// 例外になる（btoa）／文字化けする（atob）。

export function encodeTextToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export function decodeBase64ToText(base64: string): string {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

export function encodeTextToBase64DataUrl(text: string, mime = 'application/octet-stream'): string {
  return `data:${mime};base64,${encodeTextToBase64(text)}`
}
