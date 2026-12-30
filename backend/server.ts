import { defineRoom, defineServer } from "colyseus";
import { BattleRoom } from "./rooms/BattleRoom.js";
import { sharedMapData } from "../frontend/src/environment/MapData.js";
import { MAPS } from "../frontend/src/environment/maps/index.js";

const PORT = Number(process.env.PORT) || 5174;
const HOST = process.env.HOST || "127.0.0.1";

const server = defineServer({
  rooms: {
    battle: defineRoom(BattleRoom).filterBy(["size", "tier"]),
  },
  express: (app) => {
    app.get("/health", (_req: unknown, res: { json: (body: unknown) => void }) => {
      res.json({ ok: true, service: "steel-bounce-backend", rooms: "battle" });
    });
  },
});

// mapy se připraví předem, aby start bitvy nezdržel ostatní
for (const map of MAPS) sharedMapData(map);

server.listen(PORT, HOST).then(() => {
  console.log(`Steel Bounce backend: http://${HOST}:${PORT}`);
}).catch((err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} je už obsazený. Ukonči předchozí backend a spusť ho znovu.`);
    process.exit(1);
  }
  throw err;
});
