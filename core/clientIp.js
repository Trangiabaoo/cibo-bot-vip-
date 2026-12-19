const { isIP } = require("net");

function getClientIP(req) {
  const cfIP = String(req?.headers?.["cf-connecting-ip"] || "").trim();
  const cfRay = String(req?.headers?.["cf-ray"] || "").trim();
  if (cfRay && isIP(cfIP)) return cfIP;
  return String(req?.socket?.remoteAddress || "unknown");
}

module.exports = { getClientIP };
