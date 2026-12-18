import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Mao</title>
  </head>
  <body>
    <main>
      <h1>Mao</h1>
      <p>The service is online. The game is under development.</p>
    </main>
  </body>
</html>`;

export function createApp() {
  return createServer((request, response) => {
    if (request.url === "/") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(page);
      return;
    }

    if (request.url === "/health" || request.url === "/api/health") {
      response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ status: "ok", service: "mao" }));
      return;
    }

    response.writeHead(404, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "Not found" }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number.parseInt(process.env.PORT ?? "10000", 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be a valid TCP port");
  }

  const server = createApp();
  server.listen(port, "0.0.0.0", () => {
    process.stdout.write(`Mao listening on 0.0.0.0:${port}\n`);
  });
}
