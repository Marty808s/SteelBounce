import { defineRoom, defineServer } from "colyseus";
import { BattleRoom } from "./rooms/BattleRoom.js";
import { startAccounts } from "./accounts/index.js";
import { accountApi } from "./accounts/http.js";
import { status } from "./status.js";
import { sharedMapData } from "../frontend/src/environment/MapData.js";
import { MAPS } from "../frontend/src/environment/maps/index.js";

const PORT = Number(process.env.PORT) || 5174;
const HOST = process.env.HOST || "127.0.0.1";

const accounts = await startAccounts();
const api = accounts && accountApi(accounts, { dev: process.env.NODE_ENV !== "production", status });
if (accounts) {
  status.book = accounts.daybook;
  accounts.onSolo = () => status.soloDone();
  const upkeep = (): void => {
    try {
      accounts.upkeep();
    } catch (error) {
      console.error("Záloha účtů se nepovedla:", error);
    }
  };
  upkeep();
  setInterval(upkeep, 36e5).unref();
}

const server = defineServer({
  rooms: {
    battle: defineRoom(BattleRoom).filterBy(["size", "tier"]),
  },
  express: (app) => {
    app.use("/api", (req: never, res: { status: (n: number) => { json: (body: unknown) => void } }) => {
      if (api) void api(req, res as never);
      else res.status(503).json({ error: "off" });
    });
    app.get("/health", (_req: unknown, res: { json: (body: unknown) => void }) => {
      res.json({ ok: true, service: "steel-bounce-backend", rooms: "battle" });
    });
  },
});

// mapy se připraví předem, aby start bitvy nezdržel ostatní
for (const map of MAPS) sharedMapData(map);

server.listen(PORT, HOST).then(() => {
  status.watch(); // až teď, příprava map by se počítala jako zaseknutí
  console.log(`Steel Bounce backend: http://${HOST}:${PORT}`);
}).catch((err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} je už obsazený. Ukonči předchozí backend a spusť ho znovu.`);
    process.exit(1);
  }
  throw err;
});
