import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

function ensureDb(seed?: unknown) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(seed ?? { plots: [], lots: [], documents: [] }, null, 2), 'utf-8');
  }
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw);
}

function writeDb(data: unknown) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getLanIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function agriTraceApiPlugin(): Plugin {
  return {
    name: 'agritrace-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] ?? '';
        if (!url.startsWith('/api/')) {
          return next();
        }

        try {
          if (req.method === 'GET' && url === '/api/network-info') {
            return sendJson(res, 200, {
              ips: getLanIps(),
              port: server.config.server.port ?? 5173,
              protocol: 'https',
            });
          }

          if (req.method === 'GET' && url === '/api/state') {
            const db = ensureDb();
            return sendJson(res, 200, db);
          }

          if (req.method === 'POST' && url === '/api/seed') {
            const body = await readJsonBody(req);
            const db = ensureDb(body);
            if ((db.plots?.length ?? 0) === 0 && Array.isArray(body?.plots)) {
              writeDb(body);
              return sendJson(res, 200, body);
            }
            return sendJson(res, 200, db);
          }

          if (req.method === 'POST' && url === '/api/plots') {
            const plot = await readJsonBody(req);
            const db = ensureDb();
            const plots = Array.isArray(db.plots) ? db.plots : [];
            const idx = plots.findIndex((p: any) => p.id === plot.id);
            const saved = { ...plot, syncStatus: 'synced' };
            if (idx >= 0) {
              plots[idx] = saved;
            } else {
              plots.unshift(saved);
            }
            db.plots = plots;
            writeDb(db);
            return sendJson(res, 200, saved);
          }

          if (req.method === 'DELETE' && url.startsWith('/api/plots/')) {
            const id = decodeURIComponent(url.replace('/api/plots/', ''));
            const db = ensureDb();
            db.plots = (db.plots ?? []).filter((p: any) => p.id !== id);
            writeDb(db);
            return sendJson(res, 200, { deleted: id });
          }

          if (req.method === 'POST' && url === '/api/lots') {
            const lot = await readJsonBody(req);
            const db = ensureDb();
            const lots = Array.isArray(db.lots) ? db.lots : [];
            const idx = lots.findIndex((l: any) => l.id === lot.id);
            if (idx >= 0) {
              lots[idx] = lot;
            } else {
              lots.unshift(lot);
            }
            db.lots = lots;
            writeDb(db);
            return sendJson(res, 200, lot);
          }

          if (req.method === 'POST' && url === '/api/documents') {
            const doc = await readJsonBody(req);
            const db = ensureDb();
            const documents = Array.isArray(db.documents) ? db.documents : [];
            const idx = documents.findIndex((d: any) => d.id === doc.id);
            if (idx >= 0) {
              documents[idx] = doc;
            } else {
              documents.unshift(doc);
            }
            db.documents = documents;
            writeDb(db);
            return sendJson(res, 200, doc);
          }

          return sendJson(res, 404, { error: 'Not found' });
        } catch (err: any) {
          return sendJson(res, 500, { error: err?.message ?? 'Internal server error' });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), basicSsl(), agriTraceApiPlugin()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
  },
});
