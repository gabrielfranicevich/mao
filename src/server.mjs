import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createApp } from "./routes/http/app.mjs";

export { createApp };

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number.parseInt(process.env.PORT ?? "10000", 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be a valid TCP port");
  }

  const server = await createApp();
  await server.listen({ port, host: "0.0.0.0" });
  process.stdout.write("Mao listening on 0.0.0.0:" + port + "\\n");
}
