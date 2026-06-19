/**
 * A9G TLS Relay Server — Render.com Deployment
 * ─────────────────────────────────────────────────────────────
 * Accepts plain HTTP GET from the A9G tracker on port 80 and
 * forwards to https://return.codes over HTTPS.
 * 
 * Required because the A9G's hardware TLS stack cannot negotiate
 * TLS 1.2+ with Vercel.
 *
 * Zero dependencies — uses Node.js standard library only.
 */

const http = require('http');
const https = require('https');

const PORT = parseInt(process.env.PORT || '8080', 10);
const TARGET_HOST = process.env.TARGET_HOST || 'return.codes';

const server = http.createServer((req, res) => {
  const ts = new Date().toISOString();
  
  // CORS Headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (req.method === 'OPTIONS') {
    res.writeHead(204, headers);
    res.end();
    return;
  }

  // Health check endpoint for Render
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json', ...headers });
    res.end(JSON.stringify({ status: 'ok', time: ts }));
    return;
  }

  // Relay path: expect GET requests to /api/tracker/report
  if (req.method === 'GET' && req.url.startsWith('/api/tracker/report')) {
    console.log(`[${ts}] RELAYING: GET ${req.url}`);

    // Forward the GET request to return.codes via HTTPS
    const options = {
      hostname: TARGET_HOST,
      port: 443,
      path: req.url, // includes query string
      method: 'GET',
      headers: {
        'User-Agent': 'A9G-Relay/1.0',
      }
    };

    const proxyReq = https.request(options, (proxyRes) => {
      console.log(`[${ts}] RESPONSE STATUS: ${proxyRes.statusCode}`);
      
      // Copy status and headers
      res.writeHead(proxyRes.statusCode, {
        ...headers,
        'Content-Type': proxyRes.headers['content-type'] || 'text/plain',
      });
      
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error(`[${ts}] PROXY ERROR:`, err.message);
      res.writeHead(502, { 'Content-Type': 'text/plain', ...headers });
      res.end(`Proxy error: ${err.message}`);
    });

    proxyReq.end();
  } else {
    // Unknown endpoint
    res.writeHead(404, { 'Content-Type': 'text/plain', ...headers });
    res.end('Not Found');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`A9G Relay running on port ${PORT}`);
});
