// Browser terminal for the CLI. Each browser session runs bin/mystery.ts, so
// Playwright MCP can drive the same client a user uses: the arrow-key menu by
// default, or the typed shell with ?mode=shell. The page sends raw keys.
// ?animation=on|off|slow|normal|fast and ?emoji=on|off set MYSTERY_ANIMATION and
// MYSTERY_EMOJI for that session's CLI; without them,
// the server's own environment decides (the end-to-end tests set it off).
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { WebSocketServer } from "ws";
import { messageOf } from "../src/shared/message-of.ts";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { WebSocket } from "ws";

const PORT = Number(process.env.PORT ?? 4173);
const HOST = "127.0.0.1";
const CLI_PATH = fileURLToPath(new URL("../bin/mystery.ts", import.meta.url));

/** Path to [file, content type]. */
const STATIC_FILES: Record<string, readonly [string, string]> = {
  "/": ["./index.html", "text/html; charset=utf-8"],
  "/xterm.js": ["../node_modules/@xterm/xterm/lib/xterm.js", "text/javascript"],
  "/xterm.css": ["../node_modules/@xterm/xterm/css/xterm.css", "text/css"],
};

/** Server events are structured JSON, as the repository's logging rule asks. */
function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  console.log(
    JSON.stringify({ time: new Date().toISOString(), event, ...fields }),
  );
}

async function serveStatic(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const entry = STATIC_FILES[urlOf(request).pathname];
  if (!entry) {
    response.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    return;
  }
  const body = await readFile(new URL(entry[0], import.meta.url));
  response.writeHead(200, { "content-type": entry[1] }).end(body);
}

/** The ?animation= words passed on: a speed, or "on" for the default one. */
const ANIMATION_WORDS = ["on", "off", "slow", "normal", "fast"];

const EMOJI_WORDS = ["on", "off"];

/** Mode to the CLI arguments. */
const MODE_ARGUMENTS = {
  menu: ["menu"],
  shell: ["shell", "--keys"],
} as const;

type Mode = keyof typeof MODE_ARGUMENTS;

/** @returns "shell" when asked for with ?mode=shell, else "menu". */
function sessionMode(url: URL): Mode {
  return url.searchParams.get("mode") === "shell" ? "shell" : "menu";
}

/** Node gives only the path of a request. */
function urlOf(request: IncomingMessage): URL {
  return new URL(request.url ?? "/", "http://localhost");
}

/** The variable to set for the CLI; none when the word is missing or unknown. */
function variableFrom(
  name: string,
  word: string | null,
  known: readonly string[],
): Record<string, string> {
  return word !== null && known.includes(word) ? { [name]: word } : {};
}

/**
 * Starts the session's CLI in its mode, with MYSTERY_ANIMATION and
 * MYSTERY_EMOJI from ?animation= and ?emoji= when given.
 */
function spawnCli(request: IncomingMessage): {
  readonly cli: ChildProcessWithoutNullStreams;
  readonly mode: Mode;
} {
  const url = urlOf(request);
  const mode = sessionMode(url);
  const animation = url.searchParams.get("animation");
  const emoji = url.searchParams.get("emoji");
  const env = {
    ...process.env,
    ...variableFrom("MYSTERY_ANIMATION", animation, ANIMATION_WORDS),
    ...variableFrom("MYSTERY_EMOJI", emoji, EMOJI_WORDS),
  };
  const args = [CLI_PATH, ...MODE_ARGUMENTS[mode]];
  return { cli: spawn(process.execPath, args, { stdio: "pipe", env }), mode };
}

/** Pipes one browser session to its own CLI process. */
function startSession(socket: WebSocket, request: IncomingMessage): void {
  const { cli, mode } = spawnCli(request);
  logEvent("session.start", { pid: cli.pid, mode });
  const forward = (chunk: Buffer) => socket.send(chunk.toString());
  cli.stdout.on("data", forward);
  cli.stderr.on("data", forward);
  // Keys can arrive while the CLI is ending; an unhandled EPIPE stops the server.
  cli.stdin.on("error", (error) =>
    logEvent("session.input.error", { pid: cli.pid, message: error.message }),
  );
  socket.on("message", (message) => cli.stdin.write(message.toString()));
  socket.on("close", () => cli.kill());
  cli.on("exit", (code) => {
    logEvent("session.end", { pid: cli.pid, code });
    socket.send("\n[session ended]\n");
    socket.close();
  });
}

const server = createServer((request, response) => {
  serveStatic(request, response).catch((error: unknown) => {
    logEvent("request.error", { url: request.url, message: messageOf(error) });
    response.writeHead(500).end();
  });
});
new WebSocketServer({ server, path: "/terminal" }).on(
  "connection",
  startSession,
);
server.listen(PORT, HOST, () =>
  logEvent("server.ready", { url: `http://localhost:${PORT}` }),
);
