// r25 (research.md R2a): the supervisor's own channel, server side — a second instance of `durable/src/
// channel/server.ts`'s own Unix-socket pattern, reusing its safety helpers (`ensureSafeChannelDir`,
// `secureSocketFile`, `socketProblem`, `ChannelUnsafe`) completely unmodified.
import { existsSync, lstatSync, unlinkSync } from "node:fs";
import net from "node:net";
import { dirname } from "node:path";
import { userInfo } from "node:os";
import { ensureSafeChannelDir, secureSocketFile, socketProblem } from "#durable/channel/path.ts";
import { ChannelUnsafe, type Channel } from "#durable/types.ts";
import { MAX_LINE, encode, parseRequest, type SupervisorReply } from "./protocol.ts";

export interface SupervisorHandlers {
  ready(): boolean;
  registerFactory(store: string, name: string): { factoryId: string; store: string; name: string; registeredAt: number; status: string; retiredAt: number | null };
  retireFactory(factoryId: string): void;
  listFactories(): unknown[];
  crossFactoryNeeds(order?: string): Promise<unknown[]>;
  listOverlaps(): unknown[];
  ownerUp(factory: string, store: string): Promise<{ address: string } | null>;
  requestLease(factoryId: string, model: string, pin?: boolean): Promise<{ loaded: boolean; shared: boolean }>;
  releaseLease(factoryId: string, model: string): Promise<{ unloaded: boolean }>;
  probe(model: string): Promise<unknown>;
}

export async function startSupervisorChannel(socketPath: string, handlers: SupervisorHandlers): Promise<Channel> {
  const uid = userInfo().uid;
  ensureSafeChannelDir(dirname(socketPath), uid);
  if (existsSync(socketPath)) {
    const problem = socketProblem(lstatSync(socketPath), uid);
    if (problem) throw new ChannelUnsafe(socketPath, `a file already exists there and ${problem}`);
    unlinkSync(socketPath);
  }

  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let buffer = "";
    const send = (r: SupervisorReply): void => void (socket.destroyed || socket.write(encode(r)));
    const handle = async (line: string): Promise<void> => {
      const req = parseRequest(line);
      if ("error" in req) return send({ id: req.id, ok: false, error: req.error });
      try {
        switch (req.op) {
          case "ping": return send({ id: req.id, ok: true, result: { pong: true, ready: handlers.ready(), pid: process.pid } });
          case "ready": return send({ id: req.id, ok: true, result: { ready: handlers.ready() } });
          case "workshop.register": return send({ id: req.id, ok: true, result: handlers.registerFactory(req.store, req.name) });
          case "workshop.retire": handlers.retireFactory(req.factoryId); return send({ id: req.id, ok: true, result: { status: "retired" } });
          case "workshop.registry.list": return send({ id: req.id, ok: true, result: handlers.listFactories() });
          case "workshop.needs": return send({ id: req.id, ok: true, result: await handlers.crossFactoryNeeds(req.order) });
          case "workshop.owner-up": {
            if (typeof req.factory !== "string" || typeof req.store !== "string") return send({ id: req.id, ok: false, error: "bad-request: a factory and its store are needed" });
            return send({ id: req.id, ok: true, result: await handlers.ownerUp(req.factory, req.store) });
          }
          case "workshop.overlaps.list": return send({ id: req.id, ok: true, result: handlers.listOverlaps() });
          case "host.lease.request": return send({ id: req.id, ok: true, result: await handlers.requestLease(req.factoryId, req.model, req.pin) });
          case "host.lease.release": return send({ id: req.id, ok: true, result: await handlers.releaseLease(req.factoryId, req.model) });
          case "host.probe": return send({ id: req.id, ok: true, result: await handlers.probe(req.model) });
        }
      } catch (e) {
        send({ id: req.id, ok: false, error: `supervisor error: ${(e as Error).message}` });
      }
    };
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      if (buffer.length > MAX_LINE) {
        send({ id: null, ok: false, error: "bad-request: line too long" });
        return void socket.destroy();
      }
      let at: number;
      while ((at = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        if (line.trim() !== "") void handle(line);
      }
    });
    socket.on("error", () => { /* a client that vanished mid-request is not the supervisor's problem */ });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(socketPath, () => resolve());
  });
  try {
    secureSocketFile(socketPath, uid);
  } catch (e) {
    server.close();
    throw e;
  }
  return {
    socketPath,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
        try { unlinkSync(socketPath); } catch { /* already gone */ }
      }),
  };
}
