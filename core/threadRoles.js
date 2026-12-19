function extractThreadAdminIds(info) {
  if (!info || typeof info !== "object") return [];
  const out = new Set();
  const add = value => {
    if (value == null) return;
    if (typeof value === "string" || typeof value === "number") {
      const id = String(value).trim();
      if (/^\d{6,}$/.test(id)) out.add(id);
      return;
    }
    if (typeof value !== "object") return;
    // Messenger GraphQL normally returns [{ id: "UID" }]. Accept the
    // nested actor/node variants as well, without treating arbitrary objects
    // or names as IDs.
    for (const candidate of [
      value.id, value.userID, value.userId, value.userFbId, value.uid,
      value.user_id, value.fbid, value.messaging_actor?.id,
      value.node?.id, value.node?.messaging_actor?.id, value.admin?.id, value.user?.id
    ]) {
      if (candidate != null && (typeof candidate === "string" || typeof candidate === "number")) {
        const id = String(candidate).trim().replace(/^(?:fb)?id[:.]/i, "");
        if (/^\d{6,}$/.test(id)) out.add(id);
      }
    }
  };
  const addField = (value, depth = 0) => {
    if (value == null || depth > 6) return;
    if (Array.isArray(value)) {
      for (const item of value) addField(item, depth + 1);
      return;
    }
    if (typeof value === "string" || typeof value === "number") {
      add(value);
      return;
    }
    if (typeof value !== "object") return;
    add(value);
    if (Array.isArray(value.edges)) addField(value.edges, depth + 1);
    if (Array.isArray(value.nodes)) addField(value.nodes, depth + 1);
    for (const [key, item] of Object.entries(value)) {
      if (/^\\d{6,}$/.test(key) && item !== false && item != null) add(key);
      if (item !== false && item != null && typeof item === "object") addField(item, depth + 1);
      else if (item !== false && item != null && /^\\d{6,}$/.test(String(item))) add(item);
    }
  };
  for (const key of ["adminIDs", "admin_ids", "adminIds", "threadAdmins", "threadAdminIDs", "thread_admins", "admins"]) {
    if (Object.prototype.hasOwnProperty.call(info, key)) addField(info[key]);
  }
  const people = [
    ...(Array.isArray(info.userInfo) ? info.userInfo : []),
    ...(Array.isArray(info.participants) ? info.participants : []),
    ...(Array.isArray(info.members) ? info.members : [])
  ];
  for (const person of people) {
    if (!person || typeof person !== "object") continue;
    const role = String(person.role || person.participantRole || person.adminRole || "").toLowerCase();
    if (person.isAdmin === true || person.is_admin === true || person.admin === true ||
        role === "admin" || role === "administrator" || role === "thread_admin") add(person);
  }
  return [...out];
}

function hasThreadAdminMetadata(info) {
  if (!info || typeof info !== "object") return false;
  // An explicitly returned empty array is a valid empty roster. A null or
  // missing field is not proof that the API returned the admin roster.
  const keys = ["adminIDs", "admin_ids", "adminIds", "threadAdmins", "threadAdminIDs", "thread_admins", "admins"];
  if (keys.some(key => Array.isArray(info[key]) || (info[key] && typeof info[key] === "object"))) return true;
  const people = [
    ...(Array.isArray(info.userInfo) ? info.userInfo : []),
    ...(Array.isArray(info.participants) ? info.participants : []),
    ...(Array.isArray(info.members) ? info.members : [])
  ];
  return people.some(person => person && typeof person === "object" && (
    person.isAdmin === true || person.is_admin === true || person.admin === true ||
    ["admin", "administrator", "thread_admin"].includes(String(person.role || person.participantRole || person.adminRole || "").toLowerCase())
  ));
}

function getThreadInfoSafe(api, threadID, timeoutMs = 6000) {
  return new Promise(resolve => {
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value || null);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      const result = api.getThreadInfo(threadID, (err, info) => finish(err ? null : info));
      if (result && typeof result.then === "function") result.then(finish).catch(() => finish(null));
    } catch (_) { finish(null); }
  });
}

async function refreshThreadAdmins(api, threadID, group) {
  let info = await getThreadInfoSafe(api, threadID);
  if ((!info || !hasThreadAdminMetadata(info)) && typeof api.getThreadList === "function") {
    try {
      const rows = await new Promise(resolve => {
        let settled = false;
        const timer = setTimeout(() => { if (!settled) { settled = true; resolve([]); } }, 6000);
        const done = value => { if (settled) return; settled = true; clearTimeout(timer); resolve(value || []); };
        try {
          const result = api.getThreadList(100, null, [], (err, list) => done(err ? [] : list));
          if (result && typeof result.then === "function") result.then(done).catch(() => done([]));
        } catch (_) { done([]); }
      });
      const match = rows.find(row => String(row?.threadID || row?.threadId || row?.thread_id || "") === String(threadID));
      if (match && hasThreadAdminMetadata(match)) info = match;
    } catch (_) {}
  }
  if (info && hasThreadAdminMetadata(info)) {
    const ids = extractThreadAdminIds(info);
    group._fbAdmins = ids;
    group._fbAdminsTime = Date.now();
    group._fbAdminsVerified = true;
    return { info, ids, verified: true };
  }
  // Do not cache an empty/unverified result: a transient metadata omission must
  // not lock a real Messenger admin out for the next cache window.
  return { info, ids: Array.isArray(group?._fbAdmins) ? group._fbAdmins : [], verified: false };
}

module.exports = { extractThreadAdminIds, hasThreadAdminMetadata, getThreadInfoSafe, refreshThreadAdmins };
