const assert = require("assert");
const { recordCommand, verifyAuditChain } = require("../core/boxInsights");

const boxA = {};
const boxB = {};
recordCommand(boxA, { command: "warn", actorId: "123456", role: "QTV_BOX", isStaff: true }, 1000);
recordCommand(boxA, { command: "bot", actorId: "123456", role: "OWNER", isStaff: true }, 2000);
assert.strictEqual(verifyAuditChain(boxA).valid, true);
assert.strictEqual(verifyAuditChain(boxA).checked, 2);
assert.strictEqual(verifyAuditChain(boxB).entries, 0);

boxA.auditChain[0].command = "changed";
assert.strictEqual(verifyAuditChain(boxA).valid, false);
assert.strictEqual(verifyAuditChain(boxA).reason, "hash_mismatch");

const retained = {};
for (let i = 0; i < 115; i += 1) {
  recordCommand(retained, { command: "warn", actorId: "654321", role: "QTV_BOX", isStaff: true }, 10000 + i);
}
assert.strictEqual(retained.auditChain.length, 100);
assert.strictEqual(retained.auditLog.length, 100);
assert.strictEqual(verifyAuditChain(retained).valid, true);
assert.strictEqual(verifyAuditChain(retained).checked, 100);
console.log("Per-box audit integrity tests passed.");
