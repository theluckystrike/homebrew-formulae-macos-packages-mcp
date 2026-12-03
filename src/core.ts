import type { FetchText } from './types.js';

export const REPO = 'homebrew-formulae-macos-packages-mcp';
export const BASE_URL = 'https://formulae.brew.sh/api';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

interface RawFormula {
  name: string;
  full_name?: string;
  tap?: string;
  desc?: string | null;
  license?: string | null;
  homepage?: string | null;
  versions?: { stable?: string | null; head?: string | null; bottle?: boolean };
  revision?: number;
  aliases?: string[];
  oldnames?: string[];
  dependencies?: string[];
  build_dependencies?: string[];
  test_dependencies?: string[];
  recommended_dependencies?: string[];
  optional_dependencies?: string[];
  uses_from_macos?: Array<string | Record<string, string>>;
  conflicts_with?: string[];
  keg_only?: boolean;
  keg_only_reason?: { reason?: string; explanation?: string } | null;
  deprecated?: boolean;
  deprecation_date?: string | null;
  deprecation_reason?: string | null;
  disabled?: boolean;
  disable_date?: string | null;
  disable_reason?: string | null;
  caveats?: string | null;
  analytics?: {
    install_on_request?: {
      '30d'?: Record<string, number>;
      '90d'?: Record<string, number>;
      '365d'?: Record<string, number>;
    };
  };
}

interface RawCask {
  token: string;
  full_token?: string;
  tap?: string;
  name?: string[];
  desc?: string | null;
  homepage?: string | null;
  url?: string | null;
  version?: string | null;
  sha256?: string | null;
  auto_updates?: boolean | null;
  deprecated?: boolean;
  deprecation_date?: string | null;
  deprecation_reason?: string | null;
  disabled?: boolean;
  disable_date?: string | null;
  disable_reason?: string | null;
  caveats?: string | null;
  analytics?: {
    install?: {
      '30d'?: Record<string, number>;
      '90d'?: Record<string, number>;
      '365d'?: Record<string, number>;
    };
  };
}

interface RawAnalytics {
  category?: string;
  total_items?: number;
  start_date?: string;
  end_date?: string;
  total_count?: number;
  items?: Array<{
    number: number;
    formula: string;
    count: string;
    percent: string;
  }>;
}

function sanitizeBrewId(name: string, kind: 'formula' | 'cask'): string {
  const clean = name.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9@._+-]{0,127}$/.test(clean)) {
    throw new InputError(`Invalid Homebrew ${kind} name "${name}". Example: ${kind === 'formula' ? '"jq", "node", "python@3.13"' : '"visual-studio-code", "docker", "firefox"'}.`);
  }
  return clean;
}

export async function getFormulaDetails(fetchText: FetchText, args: { name: string }) {
  const name = sanitizeBrewId(args.name, 'formula');
  const url = `${BASE_URL}/formula/${encodeURIComponent(name)}.json`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawFormula;
  const installs30d = raw.analytics?.install_on_request?.['30d']?.[raw.name] ?? null;
  return {
    summary: `${raw.name} v${raw.versions?.stable ?? 'unknown'} (${raw.license ?? 'unlisted license'}${raw.deprecated ? ', DEPRECATED' : ''}${raw.disabled ? ', DISABLED' : ''})${installs30d !== null ? ` with ${installs30d.toLocaleString('en-US')} 30-day installs` : ''}.`,
    name: raw.name,
    full_name: raw.full_name ?? raw.name,
    tap: raw.tap ?? 'homebrew/core',
    desc: raw.desc ?? null,
    license: raw.license ?? null,
    homepage: raw.homepage ?? null,
    stable_version: raw.versions?.stable ?? null,
    has_bottle: Boolean(raw.versions?.bottle),
    revision: raw.revision ?? 0,
    aliases: raw.aliases ?? [],
    dependencies: raw.dependencies ?? [],
    build_dependencies: raw.build_dependencies ?? [],
    keg_only: Boolean(raw.keg_only),
    deprecated: Boolean(raw.deprecated),
    deprecation_date: raw.deprecation_date ?? null,
    disabled: Boolean(raw.disabled),
    installs_on_request_30d: installs30d,
    caveats: raw.caveats ?? null,
    formula_url: `https://formulae.brew.sh/formula/${raw.name}`,
    source: url,
  };
}

export async function getCaskDetails(fetchText: FetchText, args: { token: string }) {
  const token = sanitizeBrewId(args.token, 'cask');
  const url = `${BASE_URL}/cask/${encodeURIComponent(token)}.json`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawCask;
  const installs30d = raw.analytics?.install?.['30d']?.[raw.token] ?? null;
  return {
    summary: `Cask ${raw.token} (${raw.name?.[0] ?? raw.token}) v${raw.version ?? 'unknown'}${raw.deprecated ? ', DEPRECATED' : ''}${raw.disabled ? ', DISABLED' : ''}${installs30d !== null ? ` with ${installs30d.toLocaleString('en-US')} 30-day installs` : ''}.`,
    token: raw.token,
    names: raw.name ?? [],
    tap: raw.tap ?? 'homebrew/cask',
    desc: raw.desc ?? null,
    homepage: raw.homepage ?? null,
    version: raw.version ?? null,
    download_url: raw.url ?? null,
    sha256: raw.sha256 ?? null,
    auto_updates: raw.auto_updates ?? null,
    deprecated: Boolean(raw.deprecated),
    deprecation_date: raw.deprecation_date ?? null,
    disabled: Boolean(raw.disabled),
    installs_30d: installs30d,
    caveats: raw.caveats ?? null,
    cask_url: `https://formulae.brew.sh/cask/${raw.token}`,
    source: url,
  };
}

export async function searchFormulaeByName(
  fetchText: FetchText,
  args: { query: string; limit?: number }
) {
  const query = args.query.trim().toLowerCase();
  if (query.length < 2) {
    throw new InputError('Search query must be at least 2 characters.');
  }
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);
  const url = `${BASE_URL}/analytics/install-on-request/30d.json`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawAnalytics;
  const allItems = raw.items ?? [];
  const matches = allItems
    .filter((item) => item.formula.toLowerCase().includes(query))
    .slice(0, limit)
    .map((item) => ({
      formula: item.formula,
      rank_30d: item.number,
      installs_30d: item.count,
      percent: item.percent,
      formula_url: `https://formulae.brew.sh/formula/${item.formula}`,
    }));
  return {
    summary: `Found ${matches.length} Homebrew formulae matching "${query}" (ranked by 30-day install demand).`,
    query,
    returned_count: matches.length,
    window: '30d',
    start_date: raw.start_date ?? null,
    end_date: raw.end_date ?? null,
    matches,
    source: url,
  };
}

export async function getTopInstalledFormulae(
  fetchText: FetchText,
  args: { window?: '30d' | '90d' | '365d'; limit?: number }
) {
  const window = args.window ?? '30d';
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
  const url = `${BASE_URL}/analytics/install-on-request/${window}.json`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawAnalytics;
  const items = (raw.items ?? []).slice(0, limit).map((item) => ({
    rank: item.number,
    formula: item.formula,
    installs: item.count,
    percent: item.percent,
    formula_url: `https://formulae.brew.sh/formula/${item.formula}`,
  }));
  return {
    summary: `Top ${items.length} Homebrew formulae installed on request over ${window} (${raw.start_date ?? ''} to ${raw.end_date ?? ''}).`,
    window,
    start_date: raw.start_date ?? null,
    end_date: raw.end_date ?? null,
    total_count: raw.total_count ?? 0,
    returned_count: items.length,
    formulae: items,
    source: url,
  };
}

export async function checkFormulaDependencies(fetchText: FetchText, args: { name: string }) {
  const name = sanitizeBrewId(args.name, 'formula');
  const url = `${BASE_URL}/formula/${encodeURIComponent(name)}.json`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawFormula;
  const runtimeDeps = raw.dependencies ?? [];
  const buildDeps = raw.build_dependencies ?? [];
  const testDeps = raw.test_dependencies ?? [];
  const macosDeps = (raw.uses_from_macos ?? []).map((item) =>
    typeof item === 'string' ? item : Object.keys(item)[0] ?? ''
  ).filter(Boolean);
  return {
    summary: `${raw.name} v${raw.versions?.stable ?? 'unknown'} has ${runtimeDeps.length} runtime dependencies, ${buildDeps.length} build dependencies, and ${macosDeps.length} macOS system dependencies.`,
    name: raw.name,
    stable_version: raw.versions?.stable ?? null,
    runtime_dependencies: runtimeDeps,
    build_dependencies: buildDeps,
    test_dependencies: testDeps,
    recommended_dependencies: raw.recommended_dependencies ?? [],
    optional_dependencies: raw.optional_dependencies ?? [],
    uses_from_macos: macosDeps,
    conflicts_with: raw.conflicts_with ?? [],
    keg_only: Boolean(raw.keg_only),
    keg_only_reason: raw.keg_only_reason ?? null,
    deprecated: Boolean(raw.deprecated),
    disabled: Boolean(raw.disabled),
    source: url,
  };
}
