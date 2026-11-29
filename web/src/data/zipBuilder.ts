const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export interface ZipEntryInput {
  path: string
  content: string
  executable?: boolean
}

export function buildZip(entries: ZipEntryInput[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const prepared = entries.map((entry) => {
    const nameBytes = encoder.encode(entry.path)
    const dataBytes = encoder.encode(entry.content)
    const mode = entry.executable ? 0o100755 : 0o100644
    return {
      nameBytes,
      dataBytes,
      crc: crc32(dataBytes),
      externalAttr: (mode << 16) >>> 0,
    }
  })

  let localSize = 0
  let centralSize = 0
  for (const item of prepared) {
    localSize += 30 + item.nameBytes.length + item.dataBytes.length
    centralSize += 46 + item.nameBytes.length
  }

  const buffer = new ArrayBuffer(localSize + centralSize + 22)
  const view = new DataView(buffer)
  const out = new Uint8Array(buffer)
  let offset = 0
  const offsets: number[] = []

  const dosTime = 0
  const dosDate = 0x5421

  for (const item of prepared) {
    offsets.push(offset)
    view.setUint32(offset, 0x04034b50, true)
    view.setUint16(offset + 4, 20, true)
    view.setUint16(offset + 6, 0x0800, true)
    view.setUint16(offset + 8, 0, true)
    view.setUint16(offset + 10, dosTime, true)
    view.setUint16(offset + 12, dosDate, true)
    view.setUint32(offset + 14, item.crc, true)
    view.setUint32(offset + 18, item.dataBytes.length, true)
    view.setUint32(offset + 22, item.dataBytes.length, true)
    view.setUint16(offset + 26, item.nameBytes.length, true)
    view.setUint16(offset + 28, 0, true)
    out.set(item.nameBytes, offset + 30)
    out.set(item.dataBytes, offset + 30 + item.nameBytes.length)
    offset += 30 + item.nameBytes.length + item.dataBytes.length
  }

  const centralStart = offset
  prepared.forEach((item, index) => {
    view.setUint32(offset, 0x02014b50, true)
    view.setUint16(offset + 4, (3 << 8) | 20, true)
    view.setUint16(offset + 6, 20, true)
    view.setUint16(offset + 8, 0x0800, true)
    view.setUint16(offset + 10, 0, true)
    view.setUint16(offset + 12, dosTime, true)
    view.setUint16(offset + 14, dosDate, true)
    view.setUint32(offset + 16, item.crc, true)
    view.setUint32(offset + 20, item.dataBytes.length, true)
    view.setUint32(offset + 24, item.dataBytes.length, true)
    view.setUint16(offset + 28, item.nameBytes.length, true)
    view.setUint16(offset + 30, 0, true)
    view.setUint16(offset + 32, 0, true)
    view.setUint16(offset + 34, 0, true)
    view.setUint16(offset + 36, 0, true)
    view.setUint32(offset + 38, item.externalAttr, true)
    view.setUint32(offset + 42, offsets[index], true)
    out.set(item.nameBytes, offset + 46)
    offset += 46 + item.nameBytes.length
  })

  view.setUint32(offset, 0x06054b50, true)
  view.setUint16(offset + 4, 0, true)
  view.setUint16(offset + 6, 0, true)
  view.setUint16(offset + 8, prepared.length, true)
  view.setUint16(offset + 10, prepared.length, true)
  view.setUint32(offset + 12, centralSize, true)
  view.setUint32(offset + 16, centralStart, true)
  view.setUint16(offset + 20, 0, true)

  return out
}
