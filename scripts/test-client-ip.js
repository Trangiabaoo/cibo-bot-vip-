const assert = require("assert");
const { getClientIP } = require("../core/clientIp");

assert.strictEqual(
  getClientIP({ headers: { "cf-ray": "trace-id", "cf-connecting-ip": "203.0.113.10" }, socket: { remoteAddress: "10.0.0.2" } }),
  "203.0.113.10"
);
assert.strictEqual(
  getClientIP({ headers: { "cf-connecting-ip": "203.0.113.10" }, socket: { remoteAddress: "10.0.0.2" } }),
  "10.0.0.2"
);
assert.strictEqual(
  getClientIP({ headers: { "cf-ray": "trace-id", "cf-connecting-ip": "not-an-ip" }, socket: { remoteAddress: "10.0.0.2" } }),
  "10.0.0.2"
);
assert.strictEqual(getClientIP({ headers: {}, socket: {} }), "unknown");
console.log("Client IP resolution tests passed.");
