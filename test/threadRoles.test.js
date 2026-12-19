const assert = require("node:assert/strict");
const {
  extractThreadAdminIds,
  hasThreadAdminMetadata,
  refreshThreadAdmins
} = require("../core/threadRoles");

async function main() {
  // Exact shape returned by ws3-fca getThreadInfo: adminIDs <- thread_admins.
  const exact = { threadID: "900000000000001", isGroup: true, adminIDs: [{ id: "100000000000001" }, { id: "100000000000002" }] };
  assert.deepEqual(extractThreadAdminIds(exact).sort(), ["100000000000001", "100000000000002"]);
  assert.equal(hasThreadAdminMetadata(exact), true);

  // Accept common nested actor and UID-keyed map variants.
  assert.deepEqual(extractThreadAdminIds({ adminIDs: [{ messaging_actor: { id: "100000000000003" } }] }), ["100000000000003"]);
  assert.deepEqual(extractThreadAdminIds({ adminIDs: { "100000000000004": true } }), ["100000000000004"]);

  // Missing/null metadata and ordinary user type fields are NOT verified rosters.
  assert.equal(hasThreadAdminMetadata({ adminIDs: null, userInfo: [{ id: "100000000000005", type: "User" }] }), false);
  assert.equal(hasThreadAdminMetadata({ adminIDs: [] }), true);

  const group = {};
  const api = { getThreadInfo: (threadID, callback) => callback(null, exact) };
  const refreshed = await refreshThreadAdmins(api, exact.threadID, group);
  assert.equal(refreshed.verified, true);
  assert.deepEqual(refreshed.ids.sort(), ["100000000000001", "100000000000002"]);
  assert.equal(group._fbAdminsVerified, true);

  const unavailableGroup = { _fbAdmins: ["100000000000009"], _fbAdminsVerified: true };
  const unavailable = await refreshThreadAdmins({ getThreadInfo: (threadID, callback) => callback(null, { threadID, adminIDs: null }) }, exact.threadID, unavailableGroup);
  assert.equal(unavailable.verified, false);
  assert.deepEqual(unavailable.ids, ["100000000000009"]);
  assert.deepEqual(
    extractThreadAdminIds({ admins: { members: [{ user: { id: "100000000000006" } }] } }),
    ["100000000000006"]
  );
  console.log("threadRoles tests: OK");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
