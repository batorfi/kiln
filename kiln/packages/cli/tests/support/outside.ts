// r59 T040 (SC-007): loaded before a program with `--import`. Every connection to somewhere other than this machine is written to the file KILN_TEST_OUTSIDE names, and refused.
import { appendFileSync } from "node:fs";
import { Socket } from "node:net";

const LOCAL = /^(?:localhost|127\.\d+\.\d+\.\d+|::1|\[::1\])$/;
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (this: Socket, ...args: unknown[]): Socket {
  const first = (Array.isArray(args[0]) ? args[0][0] : args[0]) as { path?: string; host?: string; port?: number } | string | number;
  const at = typeof first === "object" ? first : typeof first === "string" ? { path: first } : { port: first, host: typeof args[1] === "string" ? args[1] : undefined };
  if (!at.path && at.host !== undefined && !LOCAL.test(at.host)) {
    if (process.env.KILN_TEST_OUTSIDE) appendFileSync(process.env.KILN_TEST_OUTSIDE, `${at.host}:${at.port}\n`);
    this.destroy(new Error(`a test's program tried to reach ${at.host}`));
    return this;
  }
  return (connect as (...a: unknown[]) => Socket).apply(this, args);
} as typeof Socket.prototype.connect;
