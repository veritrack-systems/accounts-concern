const DROP_TABLES = new Set(["fvar", "gvar", "HVAR", "avar", "STAT"]);

type TableRecord = {
  tag: string;
  checksum: number;
  offset: number;
  length: number;
};

/**
 * Satori cannot parse a variable font's `fvar` table. Source Serif 4's default
 * instance is Regular (weight 400), which already lives in `glyf`, so dropping
 * the variation tables leaves that self-hosted face usable in an OG image.
 */
export function staticFontFromVariable(input: Uint8Array): Buffer {
  const ttf = Buffer.from(input);
  const count = ttf.readUInt16BE(4);
  const records: TableRecord[] = [];
  for (let index = 0; index < count; index += 1) {
    const at = 12 + index * 16;
    const tag = ttf.toString("latin1", at, at + 4);
    if (DROP_TABLES.has(tag)) continue;
    records.push({
      tag,
      checksum: ttf.readUInt32BE(at + 4),
      offset: ttf.readUInt32BE(at + 8),
      length: ttf.readUInt32BE(at + 12),
    });
  }
  records.sort((left, right) => (left.tag < right.tag ? -1 : left.tag > right.tag ? 1 : 0));

  const tableCount = records.length;
  const searchRange = 2 ** Math.floor(Math.log2(tableCount)) * 16;
  const entrySelector = Math.floor(Math.log2(tableCount));
  const rangeShift = tableCount * 16 - searchRange;
  let cursor = 12 + tableCount * 16;
  const placed = records.map((record) => {
    const start = cursor;
    cursor += record.length + ((4 - (record.length % 4)) % 4);
    return { ...record, start };
  });

  const font = Buffer.alloc(cursor);
  font.writeUInt32BE(0x00010000, 0);
  font.writeUInt16BE(tableCount, 4);
  font.writeUInt16BE(searchRange, 6);
  font.writeUInt16BE(entrySelector, 8);
  font.writeUInt16BE(rangeShift, 10);
  for (const [index, record] of placed.entries()) {
    const at = 12 + index * 16;
    font.write(record.tag, at, 4, "latin1");
    font.writeUInt32BE(record.checksum, at + 4);
    font.writeUInt32BE(record.start, at + 8);
    font.writeUInt32BE(record.length, at + 12);
    ttf.copy(font, record.start, record.offset, record.offset + record.length);
  }
  return font;
}
