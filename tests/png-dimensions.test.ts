import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertPngDimensions,
  readPngDimensions,
} from "../scripts/png-dimensions.ts";

function header(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

test("PNG dimensions reflect captured output rather than earlier DOM geometry", () => {
  const png = header(760, 313);
  assert.deepEqual(readPngDimensions(png), { width: 760, height: 313 });
  assertPngDimensions(png, { width: 760, height: 313 }, "weather.png");
  assert.throws(
    () => assertPngDimensions(png, { width: 760, height: 291 }, "weather.png"),
    /weather\.png recorded dimensions do not match/,
  );
});

test("PNG dimensions reject malformed and impossible headers", () => {
  const png = header(760, 313);
  assert.throws(() => readPngDimensions(png.subarray(0, 20)), /Invalid PNG/);
  png.write("IDAT", 12);
  assert.throws(() => readPngDimensions(png), /Invalid PNG IHDR/);
  assert.throws(
    () => readPngDimensions(header(760, 0)),
    /Invalid PNG dimensions/,
  );
  assert.throws(
    () => readPngDimensions(header(0x80000000, 1)),
    /Invalid PNG dimensions/,
  );
});
