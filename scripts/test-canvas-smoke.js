"use strict";

const assert = require("assert");
const { createCanvas, loadImage } = require("canvas");

async function main() {
  const canvas = createCanvas(64, 64);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, 64, 64);
  const png = canvas.toBuffer("image/png");
  assert(Buffer.isBuffer(png), "canvas.toBuffer must return a Buffer");
  assert(png.length > 50, "PNG output should not be empty");
  assert.deepStrictEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.strictEqual(typeof loadImage, "function");
  require("../modules/design");
  require("../core/boxPoster");
  process.stdout.write("Canvas v3 smoke test passed.\n");
}

main().catch(error => {
  process.stderr.write(String(error && error.stack || error) + "\n");
  process.exitCode = 1;
});
