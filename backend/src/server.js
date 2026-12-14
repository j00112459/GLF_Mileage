import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { createApi } from './api.js';
import { memoryPersistence } from './persistence.js';

export function createApiServer(persistence = memoryPersistence(), options = {}) {
  const handler = createApi(persistence, options);
  return createServer(async (req, res) => {
    try {
      const init = { method: req.method, headers: req.headers };
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        init.body = Readable.toWeb(req);
        init.duplex = 'half';
      }
      const result = await handler(new Request(new URL(req.url, 'http://' + (req.headers.host ?? '127.0.0.1')), init));
      if (!res.destroyed) {
        res.writeHead(result.status, Object.fromEntries(result.headers));
        res.end(result.body ? Buffer.from(await result.arrayBuffer()) : undefined);
      }
    } catch (error) {
      console.error(error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4100);
  const file = process.env.GLF_DB_FILE;
  const persistence = file ? (await import('./sqlite.js')).sqlitePersistence(file) : memoryPersistence();
  const eagleReward = process.env.GLF_EAGLE_REWARD === undefined ? undefined : Number(process.env.GLF_EAGLE_REWARD);
  createApiServer(persistence, {
    mock: process.env.GLF_MOCK_DATA !== 'false',
    adminPassword: process.env.GLF_ADMIN_PASSWORD,
    collectorKey: process.env.GLF_COLLECTOR_KEY,
    eagleReward,
  }).listen(port, '127.0.0.1', () => console.log('Rewards API: http://127.0.0.1:' + port));
}
