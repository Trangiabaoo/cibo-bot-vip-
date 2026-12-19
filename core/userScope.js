function ensureUserStore(group) {
  if (!group || typeof group !== "object" || Array.isArray(group)) {
    throw new Error("Group context is required for a scoped user store.");
  }
  if (!group.users || typeof group.users !== "object" || Array.isArray(group.users)) {
    group.users = {};
    return true;
  }
  return false;
}

function createDefaultUser(uid, name) {
  return {
    uid,
    name,
    balance: 1000,
    bank: 0,
    transactions: [],
    gamePoints: 0,
    validMsgs: 0,
    lastDaily: 0,
    lastWork: 0,
    lastValidInteract: 0,
    tutien: {
      created: false,
      dao: "Chính Đạo",
      realmIndex: 0,
      level: 1,
      exp: 0,
      hp: 150,
      atk: 30,
      def: 15,
      weapon: "Mộc Kiếm",
      armor: "Bố Y",
      inventory: [],
      lastCultivate: 0
    }
  };
}

function getScopedUser(group, uid, name = "Thành viên") {
  const id = String(uid || "").trim();
  if (!/^\d{6,}$/.test(id)) throw new Error("UID không hợp lệ khi tạo hồ sơ thành viên.");
  let changed = ensureUserStore(group);
  const displayName = name && name !== "Thành viên"
    ? String(name)
    : (group.interact?.names?.[id] || "Thành viên");
  if (!group.users[id]) {
    group.users[id] = createDefaultUser(id, displayName);
    changed = true;
  } else if (displayName !== "Thành viên" && group.users[id].name !== displayName) {
    group.users[id].name = displayName;
    changed = true;
  }
  return { user: group.users[id], changed };
}

module.exports = { ensureUserStore, createDefaultUser, getScopedUser };
