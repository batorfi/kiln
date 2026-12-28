// r67 T037: loaded before a real `kiln owner` (`--import`). Every name but this machine's own is a public address, and every request with TLS goes to the pretend sites on this machine: KILN's own checks run as they do for real, and nothing leaves.
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
const port = Number(process.env.PLAYED_WEB_PORT);
const real = dns.lookup;
dns.lookup = (host, o, done) => /^[\d.:]+$|^localhost$/.test(String(host)) ? (done ? real(host, o, done) : real(host, o)) : (done ?? o)(null, o?.all ? [{ address: "93.184.216.34", family: 4 }] : "93.184.216.34", 4);
https.request = ({ servername: _s, rejectUnauthorized: _r, ...o }, answered) => http.request({ ...o, host: "127.0.0.1", port }, answered);
https.get = () => { throw new Error("nothing real is read in a test"); };
syncBuiltinESMExports();
