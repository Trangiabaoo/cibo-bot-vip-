const assert = require("node:assert/strict");
const { getScopedUser } = require("../core/userScope");

try {
  const uid = "123456789012345";
  const legacyUsers = {
    [uid]: { uid, name: "Hồ sơ cũ", balance: 888888, bank: 777777, tutien: { created: true, exp: 999999 } }
  };
  const boxA = {};
  const boxB = {};

  const a = getScopedUser(boxA, uid, "Thành viên A").user;
  const b = getScopedUser(boxB, uid, "Thành viên B").user;

  assert.notStrictEqual(a, b, "same UID in different boxes must have separate objects");
  assert.equal(a.balance, 1000);
  assert.equal(b.balance, 1000);

  a.balance = 9876;
  a.bank = 4321;
  a.validMsgs = 42;
  a.tutien.exp = 765;
  a.transactions.push({ type: "+", amt: 10, note: "box A only" });

  assert.equal(getScopedUser(boxA, uid, "Thành viên A").user.balance, 9876);
  assert.equal(getScopedUser(boxB, uid, "Thành viên B").user.balance, 1000);
  assert.equal(boxB.users[uid].bank, 0);
  assert.equal(boxB.users[uid].validMsgs, 0);
  assert.equal(boxB.users[uid].tutien.exp, 0);
  assert.equal(boxB.users[uid].transactions.length, 0);

  assert.equal(legacyUsers[uid].balance, 888888, "legacy shared balance must remain unchanged");
  assert.equal(legacyUsers[uid].tutien.exp, 999999, "legacy cultivation data must remain unchanged");
  assert.throws(() => getScopedUser(boxA, "not-a-uid"), /UID/);

  console.log("PASS: member profile, wallet, stats and cultivation are isolated by box.");
  process.exit(0);
} catch (error) {
  console.error(error);
  process.exit(1);
}
