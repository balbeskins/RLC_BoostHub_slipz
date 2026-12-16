// @ts-check
"use strict";

/**
 * Where this PC can be reached, for the direct link (ported from RL Duo's net.rs):
 *  - stun()      the public address the internet sees for our UDP socket (public STUN servers, only to learn it)
 *  - upnp*       ask the home router to forward a UDP port to us (SSDP + the IGD SOAP calls), and remove it again
 *  - lanIPv4(), globalIPv6()   the addresses of this PC (the route to a public address, nothing is sent)
 *  - candidates()  all of them, for the other side to try at once
 *
 * Addresses are written "ip:port" for IPv4 and "[ip]:port" for IPv6.
 */

const dgram = require("dgram");
const http = require("http");
const crypto = require("crypto");

const STUN_SERVERS = ["stun.l.google.com:19302", "stun.cloudflare.com:3478", "stun1.l.google.com:19302"];
const COOKIE = 0x2112a442;

/** "ip:port" / "[ip]:port" -> { ip, port, v6 } */
function parseAddr(s) {
  const m = /^\[([^\]]+)\]:(\d+)$/.exec(String(s)) || /^([^:]+):(\d+)$/.exec(String(s));
  if (!m) return null;
  return { ip: m[1], port: Number(m[2]), v6: m[1].includes(":") };
}
const fmtAddr = (ip, port) => {
  const v4 = String(ip).replace(/^::ffff:/i, "");
  return v4.includes(":") ? `[${v4}]:${port}` : `${v4}:${port}`;
};
/** for sending from a dual-stack (udp6) socket: IPv4 as ::ffff:a.b.c.d */
const sendIp = (ip) => (String(ip).includes(":") ? ip : `::ffff:${ip}`);

/** a STUN binding request and its transaction id */
function stunRequest() {
  const tx = crypto.randomBytes(12);
  const b = Buffer.alloc(20);
  b.writeUInt16BE(0x0001, 0);
  b.writeUInt16BE(0, 2);
  b.writeUInt32BE(COOKIE, 4);
  tx.copy(b, 8);
  return { tx, packet: b };
}
/** the mapped address in a STUN success response, or null */
function parseStun(b, tx) {
  if (b.length < 20 || b.readUInt16BE(0) !== 0x0101 || b.readUInt32BE(4) !== COOKIE) return null;
  if (tx && !b.subarray(8, 20).equals(tx)) return null;
  let i = 20;
  let plain = null;
  while (i + 4 <= b.length) {
    const typ = b.readUInt16BE(i);
    const len = b.readUInt16BE(i + 2);
    const v = b.subarray(i + 4, i + 4 + len);
    if ((typ === 0x0020 || typ === 0x0001) && len >= 8 && v[1] === 0x01) {
      let port = v.readUInt16BE(2);
      const ip = [v[4], v[5], v[6], v[7]];
      if (typ === 0x0020) {
        port ^= COOKIE >>> 16;
        const c = [0x21, 0x12, 0xa4, 0x42];
        for (let k = 0; k < 4; k++) ip[k] ^= c[k];
        return fmtAddr(ip.join("."), port);
      }
      plain = fmtAddr(ip.join("."), port);
    }
    i += 4 + ((len + 3) & ~3);
  }
  return plain;
}

/**
 * Our public address through `sock` (a bound udp6 dual-stack socket). The socket's own message handler must hand
 * STUN replies to `onReply` (the link does: see link.js). Resolves "ip:port" or null.
 * @param {{ send: (buf: Buffer, port: number, host: string) => void, dns?: (host: string) => Promise<string|null> }} io
 */
async function stun(io, servers = STUN_SERVERS, waitMs = 600) {
  const dns = io.dns || lookup4;
  for (const s of servers) {
    const [host, port] = s.split(":");
    const ip = await dns(host);
    if (!ip) continue;
    const { tx, packet } = stunRequest();
    for (let tries = 0; tries < 3; tries++) {
      const got = await new Promise((resolve) => {
        const t = setTimeout(() => done(null), waitMs);
        const done = (v) => {
          clearTimeout(t);
          pendingStun.delete(tx.toString("hex"));
          resolve(v);
        };
        pendingStun.set(tx.toString("hex"), (buf) => {
          const a = parseStun(buf, tx);
          if (a) done(a);
        });
        try {
          io.send(packet, Number(port), sendIp(ip));
        } catch (e) {
          done(null);
        }
      });
      if (got) return got;
    }
  }
  return null;
}
/** STUN replies waiting for their request (by transaction id) */
const pendingStun = new Map();
/** hand a received packet to a waiting STUN request; true when it was one */
function onStunReply(buf) {
  if (buf.length < 20 || buf.readUInt32BE(4) !== COOKIE) return false;
  const f = pendingStun.get(buf.subarray(8, 20).toString("hex"));
  if (f) f(buf);
  return true;
}

function lookup4(host) {
  return new Promise((resolve) => {
    require("dns").lookup(host, { family: 4 }, (err, a) => resolve(err ? null : a));
  });
}

/** the source address the system would use towards `target` (nothing is sent: a connected UDP socket) */
function routeSource(type, target, port) {
  return new Promise((resolve) => {
    const s = dgram.createSocket(type);
    const end = (v) => {
      try {
        s.close();
      } catch (e) {
        /* closed */
      }
      resolve(v);
    };
    s.on("error", () => end(null));
    try {
      s.connect(port, target, () => {
        try {
          end(s.address().address);
        } catch (e) {
          end(null);
        }
      });
    } catch (e) {
      end(null);
    }
  });
}
async function lanIPv4() {
  const ip = await routeSource("udp4", "8.8.8.8", 80);
  return ip && ip !== "0.0.0.0" && !ip.startsWith("127.") ? ip : null;
}
async function globalIPv6() {
  const ip = await routeSource("udp6", "2001:4860:4860::8888", 80);
  return ip && /^[23][0-9a-f]{3}:/i.test(ip) ? ip : null;
}

// ------------------------------------------------------------------ UPnP (Internet Gateway Device)

const IGD_SERVICES = ["urn:schemas-upnp-org:service:WANIPConnection:2", "urn:schemas-upnp-org:service:WANIPConnection:1", "urn:schemas-upnp-org:service:WANPPPConnection:1"];

/** find the router's IGD control URL (SSDP on the LAN), or null after `waitMs` */
function upnpDiscover(waitMs = 2500) {
  return new Promise((resolve) => {
    const s = dgram.createSocket("udp4");
    let done = false;
    const end = (v) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      try {
        s.close();
      } catch (e) {
        /* closed */
      }
      resolve(v);
    };
    const t = setTimeout(() => end(null), waitMs);
    s.on("error", () => end(null));
    s.on("message", async (msg) => {
      const loc = /^location:\s*(\S+)/im.exec(msg.toString("latin1"));
      if (!loc || done) return;
      const ctl = await igdControl(loc[1]).catch(() => null);
      if (ctl) end(ctl);
    });
    s.bind(0, () => {
      const q = (st) => Buffer.from(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`);
      for (const st of ["urn:schemas-upnp-org:device:InternetGatewayDevice:1", "urn:schemas-upnp-org:device:InternetGatewayDevice:2", "urn:schemas-upnp-org:service:WANIPConnection:1"]) {
        s.send(q(st), 1900, "239.255.255.250");
      }
    });
  });
}
function httpText(url, body, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: body ? "POST" : "GET", headers, timeout: 3000 }, (res) => {
      let t = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (t += c.length + t.length > 1e6 ? "" : c));
      res.on("end", () => resolve({ status: res.statusCode, text: t }));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}
/** the control URL and service type of the router's WAN connection, from its description XML */
async function igdControl(location) {
  const { text } = await httpText(location);
  for (const type of IGD_SERVICES) {
    const i = text.indexOf(`<serviceType>${type}</serviceType>`);
    if (i < 0) continue;
    const rest = text.slice(i, text.indexOf("</service>", i));
    const ctl = /<controlURL>\s*([^<]+?)\s*<\/controlURL>/.exec(rest);
    if (ctl) return { url: new URL(ctl[1], location).toString(), type };
  }
  return null;
}
async function soap(ctl, action, args) {
  const inner = Object.entries(args).map(([k, v]) => `<${k}>${v}</${k}>`).join("");
  const body = `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${ctl.type}">${inner}</u:${action}></s:Body></s:Envelope>`;
  return httpText(ctl.url, body, { "Content-Type": 'text/xml; charset="utf-8"', SOAPAction: `"${ctl.type}#${action}"` });
}
/** forward UDP `port` of the router to this PC; resolves { addr: "extIp:port", remove() } or null */
async function upnpForward(port, desc = "BoostHub co-op") {
  const lan = await lanIPv4();
  if (!lan) return null;
  const ctl = await upnpDiscover();
  if (!ctl) return null;
  const ext = await soap(ctl, "GetExternalIPAddress", {}).catch(() => null);
  const ip = ext && /<NewExternalIPAddress>([^<]+)</.exec(ext.text);
  if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip[1])) return null;
  const add = await soap(ctl, "AddPortMapping", {
    NewRemoteHost: "",
    NewExternalPort: port,
    NewProtocol: "UDP",
    NewInternalPort: port,
    NewInternalClient: lan,
    NewEnabled: 1,
    NewPortMappingDescription: desc,
    NewLeaseDuration: 4 * 3600,
  }).catch(() => null);
  if (!add || add.status !== 200) return null;
  return {
    addr: fmtAddr(ip[1], port),
    remove: () => soap(ctl, "DeletePortMapping", { NewRemoteHost: "", NewExternalPort: port, NewProtocol: "UDP" }).catch(() => null),
  };
}

/** every address to try, best first, no doubles */
async function candidates(port, publicAddrs = []) {
  const out = [...publicAddrs];
  const v6 = await globalIPv6();
  if (v6) out.push(fmtAddr(v6, port));
  const v4 = await lanIPv4();
  if (v4) out.push(fmtAddr(v4, port));
  return [...new Set(out.filter(Boolean))];
}

module.exports = { STUN_SERVERS, parseAddr, fmtAddr, sendIp, stunRequest, parseStun, stun, onStunReply, lanIPv4, globalIPv6, upnpForward, igdControl, candidates };
