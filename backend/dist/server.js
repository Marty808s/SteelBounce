// Úvodní HTTP server pro Steel Bounce.
// Později sem přijde WebSocket, místnosti a autoritativní simulace zápasu.
import { createServer } from "node:http";
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
function sendJson(res, status, body) {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end(payload);
}
function handleRequest(req, res) {
    const method = req.method ?? "GET";
    const url = req.url ?? "/";
    if (method === "OPTIONS") {
        res.writeHead(204, {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
        });
        res.end();
        return;
    }
    if (method === "GET" && (url === "/" || url === "/health")) {
        sendJson(res, 200, {
            ok: true,
            service: "steel-bounce-backend",
            message: "Steel Bounce backend běží.",
        });
        return;
    }
    sendJson(res, 404, { ok: false, error: "Nenalezeno" });
}
const server = createServer(handleRequest);
server.listen(PORT, HOST, () => {
    console.log(`Steel Bounce backend: http://${HOST}:${PORT}`);
});
//# sourceMappingURL=server.js.map