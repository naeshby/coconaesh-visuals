/**
 * A minimal EXIF reader for tests. It lists the tag numbers in the main EXIF
 * table and in the GPS table, so a test can prove an image really contains GPS
 * data without depending on the code that strips it.
 */
export interface ExifTags {
  ifd0: number[];
  gps: number[];
  hasGps: boolean;
}

export function parseExifTags(exif: Buffer): ExifTags {
  const start = exif.subarray(0, 6).toString("latin1") === "Exif\0\0" ? 6 : 0;
  const tiff = exif.subarray(start);
  const order = tiff.subarray(0, 2).toString("latin1");
  if (order !== "II" && order !== "MM") throw new Error("The EXIF data has no TIFF header.");
  const little = order === "II";

  const u16 = (offset: number) => (little ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset));
  const u32 = (offset: number) => (little ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset));

  const readTable = (offset: number): Array<{ tag: number; value: number }> => {
    const count = u16(offset);
    const entries: Array<{ tag: number; value: number }> = [];
    for (let i = 0; i < count; i += 1) {
      const entry = offset + 2 + i * 12;
      entries.push({ tag: u16(entry), value: u32(entry + 8) });
    }
    return entries;
  };

  const ifd0 = readTable(u32(4));
  const gpsPointer = ifd0.find((entry) => entry.tag === 0x8825);
  const gps = gpsPointer ? readTable(gpsPointer.value) : [];

  return {
    ifd0: ifd0.map((entry) => entry.tag),
    gps: gps.map((entry) => entry.tag),
    hasGps: gps.length > 0,
  };
}