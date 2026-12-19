const assert = require("assert");
const { checkIn, attendanceRanking, recordCommand, getAnalytics } = require("../core/boxInsights");

const boxA = { users: { "123456": { name: "A" } } };
const boxB = { users: { "123456": { name: "B" } } };
const uid = "123456";
const day1 = Date.parse("2026-12-18T05:00:00.000Z");
const day2 = Date.parse("2026-12-19T05:00:00.000Z");

const first = checkIn(boxA, uid, day1);
assert.strictEqual(first.checked, true);
assert.strictEqual(first.record.total, 1);
assert.strictEqual(first.record.streak, 1);
assert.strictEqual(checkIn(boxA, uid, day1 + 1000).checked, false);
const secondDay = checkIn(boxA, uid, day2);
assert.strictEqual(secondDay.record.streak, 2);
assert.strictEqual(checkIn(boxB, uid, day2).record.total, 1);
assert.strictEqual(boxB.attendance.users[uid].streak, 1);
assert.strictEqual(attendanceRanking(boxA, 10)[0].uid, uid);

recordCommand(boxA, { command: "diemdanh", actorId: uid, role: "QTV_BOX", isStaff: true }, day2);
recordCommand(boxA, { command: "ping", actorId: uid, role: "MEMBER", isStaff: false }, day2);
recordCommand(boxB, { command: "ping", actorId: uid, role: "MEMBER", isStaff: false }, day2);
assert.strictEqual(boxA.commandStats.total, 2);
assert.strictEqual(boxB.commandStats.total, 1);
assert.strictEqual(boxA.auditLog.length, 1);
assert.strictEqual(boxB.auditLog, undefined);
assert.strictEqual(getAnalytics(boxA, day2).commandCount, 2);
assert.strictEqual(getAnalytics(boxB, day2).commandCount, 1);
assert.strictEqual(getAnalytics(boxA, day2).attendanceToday, 1);
assert.strictEqual(getAnalytics(boxB, day2).attendanceToday, 1);
console.log("Box insights isolation tests passed.");
