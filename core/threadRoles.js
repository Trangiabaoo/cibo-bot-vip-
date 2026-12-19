function extractThreadAdminIds(info) {
  if (!info || typeof info !== "object") return [];
  const out = new Set();
  const add = value => {
    const id = String(value?.id || value?.userID || value?.userFbId || value?.uid || value?.user_id || value || "").trim();
    if (/^\\d{6,}$/.test(id)) out.add(id);
  };
  const addField = value => {
    if (Array.isArray(value)) value.forEach(add);
    else if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (/^\\d{6,}$/.test(key) && item !== false && item != null) out.add(key);
        else if (item !== false && item != null) add(item);
      }
    } else if (value != null) add(value);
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
    const role = String(person.role || person.type || person.participantRole || person.adminRole || "").toLowerCase();
    if (person.isAdmin === true || person.is_admin === true || person.admin === true ||
        role === "admin" || role === "administrator" || role === "thread_admin") add(person);
  }
  return [...out];
}

function hasThreadAdminMetadata(info) {
  if (!info || typeof info !== "object") return false;
  const keys = ["adminIDs", "admin_ids", "adminIds", "threadAdmins", "threadAdminIDs", "thread_admins", "admins"];
  if (keys.some(key => Object.prototype.hasOwnProperty.call(info, key))) return true;
  const people = [
    ...(Array.isArray(info.userInfo) ? info.userInfo : []),
    ...(Array.isArray(info.participants) ? info.participants : []),
    ...(Array.isArray(info.members) ? info.members : [])
  ];
  return people.some(person => person && typeof person === "object" &&
    ["isAdmin", "is_admin", "admin", "role", "type", "participantRole", "adminRole"].some(key =>
      Object.prototype.hasOwnProperty.call(person, key)));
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
