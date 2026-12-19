const assert = require("assert");
const { createBoxBackup, validateBoxBackup, mergeRestoredGroup, isSafeJsonTree } = require("../core/boxBackup");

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

const prototypeKey = JSON.parse(JSON.stringify(backup));
prototypeKey.group.users["111111"].__proto__ = { elevated: true };
assert.strictEqual(validateBoxBackup(prototypeKey, "123456789").reason, "invalid_envelope_or_unsafe_structure");
assert.strictEqual(Object.prototype.elevated, undefined);

let deeplyNested = {};
let cursor = deeplyNested;
for (let i = 0; i < 55; i++) {
  cursor.child = {};
  cursor = cursor.child;
}
assert.strictEqual(isSafeJsonTree(deeplyNested), false);
assert.throws(() => createBoxBackup("123456789", deeplyNested), /vượt giới hạn an toàn/);

const live = {
  threadID: "123456789",
  admins: ["777777"],
  qtvList: { "888888": true },
  sec: { banned: ["999999"], muted: [], rule: "Luật mới" },
  botEnabled: false,
  botTempUntil: 12345
};
const oldSnapshot = {
  threadID: "123456789",
  admins: ["111111"],
  qtvList: { "222222": true },
  sec: { banned: [], muted: [], rule: "Luật cũ" },
  botEnabled: true,
  users: { "111111": { balance: 50 } }
};
const merged = mergeRestoredGroup(live, oldSnapshot, "123456789");
assert.deepStrictEqual(merged.admins, ["777777"]);
assert.deepStrictEqual(merged.qtvList, { "888888": true });
assert.deepStrictEqual(merged.sec, live.sec);
assert.strictEqual(merged.botEnabled, false);
assert.strictEqual(merged.botTempUntil, 12345);
assert.strictEqual(merged.users["111111"].balance, 50);
console.log("Per-box backup/restore tests passed.");