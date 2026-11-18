import { createServer } from "node:http";
import next from "next";
import { attachRealtimeSync } from "./dist/realtime.js";
import { runRetention } from "./dist/retention.js";
import { migrate } from "./dist/migrate.js";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT || 3000);
const app = next({ dev, webpack: dev });
const handle = app.getRequestHandler();

await app.prepare();
await migrate();
const server = createServer((req, res) => handle(req, res));
attachRealtimeSync(server);
const retentionTimer = setInterval(() => void runRetention().catch(console.error), 60 * 60 * 1000);
retentionTimer.unref();
server.listen(port, "0.0.0.0", () => {
  console.log(`Obsidian Sync Hub listening on http://0.0.0.0:${port}`);
});
