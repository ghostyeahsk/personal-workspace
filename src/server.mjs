import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './app.mjs';

// Load optional .env file without external dependencies
function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const app = createApp();

app.server.listen(PORT, HOST, () => {
  console.log(`个人工作台（Personal Workspace）已启动: http://localhost:${PORT}`);
  console.log(`数据库路径: ${process.env.DATABASE_PATH || './data/workspace.db'}`);
  console.log(`密码锁状态: ${app.auth.isEnabled() ? '已开启 (APP_PASSWORD)' : '未开启（免登录直入）'}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    await app.close();
    process.exit(0);
  });
}
