// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  checkFormulaDependencies,
  getCaskDetails,
  getFormulaDetails,
  getTopInstalledFormulae,
  InputError,
  REPO,
  searchFormulaeByName,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'homebrew-formulae-macos-packages',
  metaDescription:
    'Live Homebrew Formulae API for macOS and Linux formula details, cask metadata, search, top installs, and dependency audits over MCP.',
  intro:
    'Live Homebrew Formulae and Cask intelligence for macOS fleet management, developer workstation audits, dependency trees, and install trends.',
};

export const TOOL_INFO = [
  {
    name: 'get_formula_details',
    blurb: 'Fetch stable version, license, bottle status, deprecation flags, and 30-day install counts for a Homebrew formula.',
  },
  {
    name: 'get_cask_details',
    blurb: 'Inspect a macOS Homebrew Cask for app version, download URL, SHA256, auto-update flag, and install volume.',
  },
  {
    name: 'search_formulae_by_name',
    blurb: 'Search active Homebrew formulae by name substring ranked by 30-day install-on-request demand.',
  },
  {
    name: 'get_top_installed_formulae',
    blurb: 'List the top installed-on-request Homebrew formulae over 30-day, 90-day, or 365-day windows.',
  },
  {
    name: 'check_formula_dependencies',
    blurb: 'Audit runtime, build, test, optional, macOS system dependencies, conflicts, and keg-only status for a formula.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Homebrew API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_formula_details',
    {
      title: 'Get Homebrew formula details',
      description: 'Fetch stable version, license, homepage, bottle status, deprecation flags, and 30-day installs for a Homebrew formula.',
      inputSchema: {
        name: z.string().min(1).describe('Homebrew formula name (e.g. "jq", "gh", "node", "python@3.13").'),
      },
      annotations: { title: 'Get Homebrew formula details', ...RO },
    },
    wrap((a: any) => getFormulaDetails(fetchText, a))
  );

  server.registerTool(
    'get_cask_details',
    {
      title: 'Get Homebrew macOS cask details',
      description: 'Retrieve macOS application cask version, download URL, SHA256 checksum, auto-update support, and 30-day installs.',
      inputSchema: {
        token: z.string().min(1).describe('Homebrew cask token (e.g. "visual-studio-code", "docker", "firefox", "iterm2").'),
      },
      annotations: { title: 'Get Homebrew macOS cask details', ...RO },
    },
    wrap((a: any) => getCaskDetails(fetchText, a))
  );

  server.registerTool(
    'search_formulae_by_name',
    {
      title: 'Search Homebrew formulae by name',
      description: 'Search Homebrew formulae by case-insensitive name substring ranked by 30-day install demand.',
      inputSchema: {
        query: z.string().min(2).describe('Name substring to match (e.g. "postgres", "python", "kube", "ffmpeg").'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum matching formulae to return (default 20).'),
      },
      annotations: { title: 'Search Homebrew formulae by name', ...RO },
    },
    wrap((a: any) => searchFormulaeByName(fetchText, a))
  );

  server.registerTool(
    'get_top_installed_formulae',
    {
      title: 'Get top installed Homebrew formulae',
      description: 'List the most installed-on-request Homebrew formulae over 30-day, 90-day, or 365-day analytics windows.',
      inputSchema: {
        window: z.enum(['30d', '90d', '365d']).optional().describe('Analytics window (default "30d").'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum formulae to return (default 20).'),
      },
      annotations: { title: 'Get top installed Homebrew formulae', ...RO },
    },
    wrap((a: any) => getTopInstalledFormulae(fetchText, a))
  );

  server.registerTool(
    'check_formula_dependencies',
    {
      title: 'Check Homebrew formula dependencies',
      description: 'Inspect runtime, build, test, optional, and macOS system dependencies plus conflicts and keg-only status for a Homebrew formula.',
      inputSchema: {
        name: z.string().min(1).describe('Homebrew formula name (e.g. "jq", "ffmpeg", "postgresql@17").'),
      },
      annotations: { title: 'Check Homebrew formula dependencies', ...RO },
    },
    wrap((a: any) => checkFormulaDependencies(fetchText, a))
  );

  return server;
}
