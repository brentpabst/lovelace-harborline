import assert from "node:assert/strict";

const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

type Dimensions = { width: number; height: number };

/** Read the dimensions of the encoded PNG, not a pre-capture layout box. */
export function readPngDimensions(png: Buffer): Dimensions {
  assert(
    png.length >= 33 &&
      png.subarray(0, 8).equals(signature) &&
      png.readUInt32BE(8) === 13 &&
      png.toString("ascii", 12, 16) === "IHDR",
    "Invalid PNG IHDR header",
  );
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert(
    width > 0 && height > 0 && width <= 0x7fffffff && height <= 0x7fffffff,
    "Invalid PNG dimensions",
  );
  return { width, height };
}

export function assertPngDimensions(
  png: Buffer,
  recorded: Dimensions,
  file: string,
): void {
  assert.deepEqual(
    { width: recorded.width, height: recorded.height },
    readPngDimensions(png),
    file + " recorded dimensions do not match its verified PNG",
  );
}
