const assert = require("node:assert/strict");
const { getDB, getGroup, getUser } = require("../core/database");

try {
  const uid = "123456789012345";
  getDB().users[uid] = { uid, name: "Hồ sơ cũ", balance: 888888, bank: 777777, tutien: { created: true, exp: 999999 } };
  const a = getUser(uid, "Thành viên A", "box-isolation-A");
  const b = getUser(uid, "Thành viên B", "box-isolation-B");

  assert.notStrictEqual(a, b, "same UID in different boxes must have separate objects");
  assert.equal(a.balance, 1000);
  assert.equal(b.balance, 1000);
  assert.equal(getDB().users[uid].balance, 888888, "legacy shared record must remain unchanged in archive");

  a.balance = 9876;
  a.bank = 4321;
  a.validMsgs = 42;
  a.tutien.exp = 765;
  a.transactions.push({ type: "+", amt: 10, note: "box A only" });

  assert.equal(getUser(uid, "Thành viên A", "box-isolation-A").balance, 9876);
  assert.equal(getUser(uid, "Thành viên B", "box-isolation-B").balance, 1000);
  assert.equal(getGroup("box-isolation-B").users[uid].bank, 0);
  assert.equal(getGroup("box-isolation-B").users[uid].validMsgs, 0);
  assert.equal(getGroup("box-isolation-B").users[uid].tutien.exp, 0);
  assert.equal(getGroup("box-isolation-B").users[uid].transactions.length, 0);

  assert.equal(getDB().users[uid].balance, 888888, "scoped updates must not mutate legacy shared balances");
  assert.throws(() => getUser(uid), /threadID/);

  console.log("PASS: same UID has independent profiles, wallet, stats and cultivation per box.");
  process.exit(0);
} catch (error) {
  console.error(error);
  process.exit(1);
}
