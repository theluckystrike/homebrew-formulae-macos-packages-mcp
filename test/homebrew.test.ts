import { describe, expect, it } from 'vitest';
import {
  checkFormulaDependencies,
  getCaskDetails,
  getFormulaDetails,
  getTopInstalledFormulae,
  InputError,
  searchFormulaeByName,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const JQ_FORMULA = JSON.stringify({
  name: 'jq',
  full_name: 'jq',
  tap: 'homebrew/core',
  desc: 'Lightweight and flexible command-line JSON processor',
  license: 'MIT',
  homepage: 'https://jqlang.github.io/jq/',
  versions: { stable: '1.8.2', bottle: true },
  revision: 0,
  dependencies: ['oniguruma'],
  build_dependencies: ['autoconf'],
  test_dependencies: [],
  uses_from_macos: ['zlib'],
  conflicts_with: [],
  keg_only: false,
  deprecated: false,
  disabled: false,
  analytics: { install_on_request: { '30d': { jq: 180500 } } },
});

const VSCODE_CASK = JSON.stringify({
  token: 'visual-studio-code',
  tap: 'homebrew/cask',
  name: ['Microsoft Visual Studio Code', 'VS Code'],
  desc: 'Open-source code editor',
  homepage: 'https://code.visualstudio.com/',
  url: 'https://update.code.visualstudio.com/1.149.0/darwin-arm64/stable',
  version: '1.149.0',
  sha256: 'abc123',
  auto_updates: true,
  deprecated: false,
  disabled: false,
  analytics: { install: { '30d': { 'visual-studio-code': 45000 } } },
});

const ANALYTICS_30D = JSON.stringify({
  category: 'formula_install_on_request',
  total_items: 21580,
  start_date: '2026-11-03',
  end_date: '2026-12-03',
  total_count: 8817436,
  items: [
    { number: 1, formula: 'gh', count: '328,329', percent: '3.72' },
    { number: 2, formula: 'node', count: '243,856', percent: '2.77' },
    { number: 3, formula: 'postgresql@17', count: '120,000', percent: '1.36' },
    { number: 4, formula: 'postgresql@16', count: '90,000', percent: '1.02' },
  ],
});

const mockFetch: FetchText = async (url) => {
  if (url.endsWith('/formula/jq.json')) return JQ_FORMULA;
  if (url.endsWith('/cask/visual-studio-code.json')) return VSCODE_CASK;
  if (url.includes('/analytics/install-on-request/')) return ANALYTICS_30D;
  throw new Error('HTTP 404');
};

describe('homebrew-formulae-macos-packages-mcp', () => {
  it('registers all 5 tools', () => {
    expect(TOOL_INFO).toHaveLength(5);
  });

  it('fetches Homebrew formula details', async () => {
    const res = await getFormulaDetails(mockFetch, { name: 'jq' });
    expect(res.stable_version).toBe('1.8.2');
    expect(res.license).toBe('MIT');
    expect(res.installs_on_request_30d).toBe(180500);
  });

  it('rejects invalid formula name', async () => {
    await expect(getFormulaDetails(mockFetch, { name: '../bad' })).rejects.toThrow(InputError);
  });

  it('fetches Homebrew cask details', async () => {
    const res = await getCaskDetails(mockFetch, { token: 'visual-studio-code' });
    expect(res.version).toBe('1.149.0');
    expect(res.auto_updates).toBe(true);
    expect(res.installs_30d).toBe(45000);
  });

  it('rejects invalid cask token', async () => {
    await expect(getCaskDetails(mockFetch, { token: 'bad token!' })).rejects.toThrow(InputError);
  });

  it('searches formulae by name substring', async () => {
    const res = await searchFormulaeByName(mockFetch, { query: 'postgres' });
    expect(res.returned_count).toBe(2);
    expect(res.matches[0].formula).toBe('postgresql@17');
  });

  it('rejects short search query', async () => {
    await expect(searchFormulaeByName(mockFetch, { query: 'p' })).rejects.toThrow(InputError);
  });

  it('lists top installed formulae for a window', async () => {
    const res = await getTopInstalledFormulae(mockFetch, { window: '90d', limit: 2 });
    expect(res.window).toBe('90d');
    expect(res.returned_count).toBe(2);
    expect(res.formulae[0].formula).toBe('gh');
  });

  it('audits formula runtime, build, and macOS dependencies', async () => {
    const res = await checkFormulaDependencies(mockFetch, { name: 'jq' });
    expect(res.runtime_dependencies).toEqual(['oniguruma']);
    expect(res.build_dependencies).toEqual(['autoconf']);
    expect(res.uses_from_macos).toEqual(['zlib']);
  });

  it('normalizes versioned formula names like python@3.13', async () => {
    await expect(getFormulaDetails(mockFetch, { name: 'python@3.13' })).rejects.toThrow('HTTP 404');
  });

  it('normalizes future MCP protocol version headers cleanly', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    const out = normalizeProtocolVersion(req);
    expect(out.headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
