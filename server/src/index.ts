import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { requestLog } from './middleware/requestLog.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { saveRouter } from './routes/save.js';
import { configRouter } from './routes/config.js';
import { attachWebSocket } from './ws/server.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')) as {
  version?: string;
};
const serviceVersion = pkg.version ?? '0.0.0';

const app = express();
app.use(cors({ origin: config.browserOrigins }));
app.use(express.json({ limit: '256kb' }));
app.use(requestLog);

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'hero-camp-server',
    version: serviceVersion,
  });
});

app.use('/v1/auth', authRouter);
app.use('/v1/save', saveRouter);
app.use('/v1/config', configRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export function createGameServer() {
  const server = createServer(app);
  attachWebSocket(server);
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createGameServer();
  server.once('error', (error: NodeJS.ErrnoException) => {
    console.error(`[hero-camp-server] 无法监听 ${config.host}:${config.port}（${error.code ?? error.name}）`);
    process.exitCode = 1;
  });
  server.listen(config.port, config.host, () => {
    const { port } = server.address() as { port: number };
    console.log(`[hero-camp-server] v${serviceVersion} listening on http://${config.host}:${port}`);
  });
}
