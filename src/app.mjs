import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase } from './db/database.mjs';
import { seedIfEmpty } from './db/seed.mjs';
import { createAuthHelper } from './lib/auth.mjs';
import { sendError, serveStaticFile } from './lib/http-utils.mjs';
import { handleApiRequest } from './routes/api.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '../public');

/**
 * Create a self-contained Personal Workspace HTTP server instance.
 */
export function createApp({
  dbPath = process.env.DATABASE_PATH || './data/workspace.db',
  password = process.env.APP_PASSWORD || '',
  sessionSecret = process.env.SESSION_SECRET || '',
  publicDir = DEFAULT_PUBLIC_DIR,
  seedDemo = true,
} = {}) {
  const db = initDatabase(dbPath);
  if (seedDemo) {
    seedIfEmpty(db);
  }
  const auth = createAuthHelper({ password, secret: sessionSecret });

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || 'localhost';
      const url = new URL(req.url || '/', `http://${host}`);

      if (url.pathname.startsWith('/api/')) {
        await handleApiRequest(req, res, url, { db, auth });
        return;
      }

      serveStaticFile(req, res, publicDir, url.pathname);
    } catch (err) {
      if (err && err.message === 'INVALID_JSON') {
        return sendError(res, 400, '请求体不是有效的 JSON 格式');
      }
      if (err && err.message === 'PAYLOAD_TOO_LARGE') {
        return sendError(res, 413, '请求数据超出大小限制');
      }
      console.error('[Server Error]', err);
      if (!res.headersSent) {
        sendError(res, 500, '服务器内部错误');
      }
    }
  });

  return {
    server,
    db,
    auth,
    close() {
      return new Promise((resolve) => {
        server.close(() => {
          try {
            db.close();
          } catch {
            // ignore
          }
          resolve();
        });
      });
    },
  };
}
