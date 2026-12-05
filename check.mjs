#!/usr/bin/env node

const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ClaudeBot',
  'anthropic-ai',
  'PerplexityBot',
  'Google-Extended',
  'Bingbot',
];

function normalizeOrigin(rawUrl) {
  const withProto = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const parsed = new URL(withProto);
  return parsed.origin;
}

async function safeFetch(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'agent-readiness-checker/1.0 (+https://github.com/natalia-mikhailova)',
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, headers: res.headers, text };
  } catch (err) {
    return { ok: false, status: 0, headers: new Headers(), text: '', error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

function parseRobotsForBots(robotsText) {
  if (!robotsText) return {};
  const lines = robotsText.split(/\r?\n/);
  const rules = {};
  let currentAgents = [];

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) {
      currentAgents = [];
      continue;
    }
    const [keyRaw, ...rest] = line.split(':');
    if (!rest.length) continue;
    const key = keyRaw.trim().toLowerCase();
    const val = rest.join(':').trim();

    if (key === 'user-agent') {
      currentAgents.push(val.toLowerCase());
    } else if (key === 'disallow' && currentAgents.length) {
      for (const agent of currentAgents) {
        rules[agent] = rules[agent] || [];
        if (val) rules[agent].push(val);
      }
    }
  }

  const botStatus = {};
  const wildcardDisallows = rules['*'] || [];
  const wildcardBlockedAll = wildcardDisallows.includes('/');

  for (const bot of AI_BOTS) {
    const specific = rules[bot.toLowerCase()];
    if (specific) {
      botStatus[bot] = specific.includes('/') ? 'blocked' : 'allowed';
    } else {
      botStatus[bot] = wildcardBlockedAll ? 'blocked_by_wildcard' : 'allowed';
    }
  }
  return botStatus;
}

function extractJsonLdTypes(html) {
  const types = new Set();
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const items = Array.isArray(parsed)
        ? parsed
        : parsed['@graph']
          ? parsed['@graph']
          : [parsed];
      for (const item of items) {
        if (item && item['@type']) {
          const t = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
          t.forEach((x) => types.add(String(x)));
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return [...types];
}

async function auditSite(targetUrl) {
  const origin = normalizeOrigin(targetUrl);

  const [homeRes, homeMdRes, robotsRes, llmsRes, llmsFullRes, mcpRes, apiCatalogRes] =
    await Promise.all([
      safeFetch(origin),
      safeFetch(origin, { headers: { Accept: 'text/markdown, text/plain;q=0.9' } }),
      safeFetch(`${origin}/robots.txt`),
      safeFetch(`${origin}/llms.txt`),
      safeFetch(`${origin}/llms-full.txt`),
      safeFetch(`${origin}/.well-known/mcp.json`),
      safeFetch(`${origin}/.well-known/api-catalog`),
    ]);

  const botPolicies = robotsRes.ok ? parseRobotsForBots(robotsRes.text) : {};
  const allowedBots = Object.values(botPolicies).filter((s) => s === 'allowed').length;
  const linkHeader = homeRes.headers.get('link') || '';
  const mdContentType = homeMdRes.headers.get('content-type') || '';
  const supportsMarkdown = /text\/markdown|text\/plain/i.test(mdContentType);
  const schemaTypes = homeRes.ok ? extractJsonLdTypes(homeRes.text) : [];

  const checks = [
    { name: 'robots.txt reachable', passed: robotsRes.ok, points: 10 },
    {
      name: 'AI crawlers allowed (>=5/7)',
      passed: robotsRes.ok && allowedBots >= 5,
      points: 20,
      detail: `${allowedBots}/${AI_BOTS.length} allowed`,
    },
    { name: '/llms.txt present', passed: llmsRes.ok && llmsRes.text.trim().length > 20, points: 20 },
    {
      name: '/llms-full.txt present',
      passed: llmsFullRes.ok && llmsFullRes.text.trim().length > 20,
      points: 10,
    },
    {
      name: 'RFC 8288 Link header',
      passed: Boolean(linkHeader),
      points: 15,
      detail: linkHeader ? linkHeader.slice(0, 120) : 'none',
    },
    {
      name: 'Markdown response for Accept: text/markdown',
      passed: supportsMarkdown,
      points: 10,
      detail: mdContentType || 'none',
    },
    {
      name: 'Schema.org JSON-LD present',
      passed: schemaTypes.length > 0,
      points: 10,
      detail: schemaTypes.join(', ') || 'none',
    },
    {
      name: 'Well-known MCP or API Catalog',
      passed: mcpRes.ok || apiCatalogRes.ok,
      points: 5,
      detail: `mcp.json=${mcpRes.status}, api-catalog=${apiCatalogRes.status}`,
    },
  ];

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.points : 0), 0);

  return {
    origin,
    score,
    maxScore: 100,
    checks,
    botPolicies,
    schemaTypes,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const jsonMode = args.includes('--json');
  const urlArg = args.find((a) => !a.startsWith('--'));

  if (!urlArg) {
    console.error('Usage: node check.mjs <url> [--json]');
    process.exit(1);
  }

  const report = await auditSite(urlArg);

  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`\nAgent-Readiness & GEO Audit: ${report.origin}`);
  console.log(`Score: ${report.score}/${report.maxScore}\n`);

  for (const c of report.checks) {
    const icon = c.passed ? '[PASS]' : '[MISS]';
    const extra = c.detail ? ` (${c.detail})` : '';
    console.log(`${icon} ${c.name} (+${c.points})${extra}`);
  }

  if (Object.keys(report.botPolicies).length) {
    console.log('\nAI Crawler Policies (robots.txt):');
    for (const [bot, status] of Object.entries(report.botPolicies)) {
      console.log(`  - ${bot}: ${status}`);
    }
  }
  console.log('');
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
