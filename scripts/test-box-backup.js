const assert = require("assert");
const { createBoxBackup, validateBoxBackup } = require("../core/boxBackup");

const db = {
  groups: {
    "123456789": { threadID: "123456789", name: "Box A", users: { "111111": { balance: 1200 } } },
    "987654321": { threadID: "987654321", name: "Box B", users: { "222222": { balance: 900 } } }
  }
};
const backup = createBoxBackup("123456789", db.groups["123456789"]);
assert.strictEqual(validateBoxBackup(backup, "123456789").valid, true);
const restored = validateBoxBackup(backup, "123456789");
db.groups["123456789"] = restored.group;
assert.strictEqual(db.groups["987654321"].users["222222"].balance, 900);
assert.strictEqual(validateBoxBackup(backup, "987654321").reason, "box_id_mismatch");

const tampered = JSON.parse(JSON.stringify(backup));
tampered.group.users["111111"].balance = 999999;
assert.strictEqual(validateBoxBackup(tampered, "123456789").reason, "checksum_mismatch");

const malformed = { ...backup, group: [] };
assert.strictEqual(validateBoxBackup(malformed, "123456789").reason, "invalid_group");
console.log("Per-box backup/restore tests passed.");
