// server.js — npm install express && node server.js
const express  = require('express');
const fs       = require('fs');
const path     = require('path');
const readline = require('readline');
const https    = require('https');
const http     = require('http');

const app  = express();
const PORT = 3000;
// const CSV  = 'https://heperoza.com/labels.csv';

app.use(express.static(__dirname));

function parseLine(line) {
  const cols   = line.split('\t');
  const artist = (cols[0]||'').trim();
  const title  = (cols[1]||'').trim().replace(/##.+$/,'');
  const url    = (cols[2]||'').trim();
  if (!url.startsWith('http')) return null;
  return { artist, title, url };
}

// // ── cache CSV on startup ──
// let cachedRows = [];
// let cacheReady = false;

// function loadCache() {
//   console.log('reading CSV…');
//   const rows = [];
//   const rl   = readline.createInterface({
//     input: fs.createReadStream(CSV, { encoding:'utf8' }),
//     crlfDelay: Infinity,
//   });
//   rl.on('line',  line => { const r=parseLine(line); if(r) rows.push(r); });
//   rl.on('close', () => {
//     cachedRows = rows;
//     cacheReady = true;
//     console.log(`cached: ${rows.length} rows`);
//   });
//   rl.on('error', e => console.error(e));
// }

const MAX_FILES = 500;
const randomIndex = Math.floor(Math.random() * (MAX_FILES + 1));
const randomFile = `labels${randomIndex}.csv`;
const CSV = `https://hepedroza.com/csvs/${randomFile}`;

let cachedRows = [];
let cacheReady = false;

async function loadCache() {
  console.log('loading CSV…');

  const text = await fetch(CSV).then(r => r.text());

  cachedRows = text
    .split('\n')
    .map(parseLine)
    .filter(Boolean);

  cacheReady = true;

  console.log(`cached: ${cachedRows.length} rows`);
}

app.get('/status', (req, res) => {
  res.json({ ready: cacheReady, total: cachedRows.length });
});

app.get('/random-images', (req, res) => {
  if (!cacheReady) return res.status(503).json({ error: 'not ready' });
  const n    = Math.min(parseInt(req.query.n)||500, cachedRows.length);
  const copy = cachedRows.slice();
  for (let i=copy.length-1; i>0; i--) {
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  res.json(copy.slice(0, n));
});

// ── image proxy ──
// GET /img?url=https://lh3.googleusercontent.com/...
// Fetches the image server-side, streams it back.
// Adds a small delay between requests to avoid Google rate-limiting.
let lastFetch = 0;
const FETCH_GAP = 250; // ms between outgoing requests

app.get('/img', async (req, res) => {
  const url = req.query.url;
  if (!url || !url.startsWith('http')) {
    return res.status(400).send('bad url');
  }

  // throttle: wait until enough time has passed since last fetch
  const now  = Date.now();
  const wait = Math.max(0, FETCH_GAP - (now - lastFetch));
  await new Promise(r => setTimeout(r, wait));
  lastFetch = Date.now();

  const mod = url.startsWith('https') ? https : http;
  const reqOut = mod.get(url, {
    headers: {
      // mimic a regular browser request
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Referer':    'https://www.google.com/',
      'Accept':     'image/webp,image/apng,image/*,*/*;q=0.8',
    },
    timeout: 10000,
  }, imgRes => {
    if (imgRes.statusCode === 429) {
      console.warn('429 from Google, waiting 5s…');
      reqOut.destroy();
      setTimeout(() => {
        lastFetch = Date.now() + 5000; // push next fetch back
        res.status(429).send('rate limited');
      }, 100);
      return;
    }
    res.setHeader('Content-Type', imgRes.headers['content-type'] || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400'); // cache 1 day
    imgRes.pipe(res);
  });

  reqOut.on('error', e => {
    console.error('proxy error:', e.message);
    res.status(500).send('proxy error');
  });
  reqOut.on('timeout', () => {
    reqOut.destroy();
    res.status(504).send('timeout');
  });
});

loadCache();
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
