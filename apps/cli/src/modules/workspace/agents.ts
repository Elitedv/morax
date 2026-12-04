import fsPromises from 'fs/promises';
import path from 'path';

export interface AgentDocsOptions {
  projectName: string;
  hasServer: boolean;
  serverFramework?: 'express' | 'hono';
  serverRuntime?: 'node' | 'bun';
  hasDb: boolean;
  orm?: 'drizzle';
  dbDialect?: 'postgresql' | 'sqlite';
  postgresProvider?: 'docker' | 'neon';
  hasDocker?: boolean;
  hasDockerScripts?: boolean;
  dockerServices?: { postgres?: boolean; redis?: boolean };
  hasRedis?: boolean;
  webFramework?: 'nextjs' | 'react' | 'skip';
  linter?: string;
  formatter?: string;
  hasAuth?: boolean;
}

export function generateClaudeMd(options: AgentDocsOptions): string {
  const {
    projectName,
    hasServer,
    serverFramework,
    serverRuntime,
    hasDb,
    orm,
    dbDialect,
    postgresProvider,
    hasDocker,
    hasDockerScripts,
    dockerServices,
    webFramework,
    linter,
    formatter,
    hasAuth,
  } = options;

  const stack: string[] = ['- **Package Manager**: pnpm (workspaces)'];
  if (hasServer) {
    stack.push(
      `- **Backend Server**: ${serverFramework ?? 'express'} (${serverRuntime ?? 'node'}) in \`apps/server\``,
    );
  }
  if (webFramework && webFramework !== 'skip') {
    stack.push(
      `- **Frontend Web**: ${webFramework === 'nextjs' ? 'Next.js (App Router)' : 'React (Vite)'} in \`apps/web\``,
    );
  }
  if (hasDb && orm === 'drizzle') {
    stack.push(
      `- **Database & ORM**: Drizzle ORM (${dbDialect ?? 'postgresql'}${postgresProvider ? ` - ${postgresProvider}` : ''}) in \`packages/db\``,
    );
  }
  if (hasAuth) {
    stack.push(
      '- **Authentication**: Better Auth with Drizzle adapter in `@packages/auth`',
    );
  }
  if (hasDocker) {
    const services = [
      dockerServices?.postgres ? 'PostgreSQL' : null,
      dockerServices?.redis ? 'Redis' : null,
    ]
      .filter(Boolean)
      .join(', ');
    stack.push(
      `- **Docker Infrastructure**: Compose services (${services || 'local containers'})`,
    );
  }
  if (linter && linter !== 'none') {
    stack.push(`- **Linter**: ${linter}`);
  }
  if (formatter && formatter !== 'none') {
    stack.push(`- **Formatter**: ${formatter}`);
  }

  const commands: string[] = [
    '```bash',
    '# Development',
    'pnpm dev                # Start all applications concurrently',
    'pnpm build              # Build all workspace applications and packages',
    '',
    '# Code Quality',
    'pnpm lint               # Run linter across all workspaces',
    'pnpm format             # Format codebase files',
  ];

  if (hasDocker) {
    if (hasDockerScripts) {
      commands.push(
        '',
        '# Docker Infrastructure (Runner script)',
        './scripts/docker.sh infra-up          # Start Docker infrastructure services',
        './scripts/docker.sh infra-down        # Stop Docker infrastructure services',
      );
    } else {
      commands.push(
        '',
        '# Docker Infrastructure',
        'docker compose --env-file .env -f docker/docker-compose.yml up -d   # Start Docker services',
        'docker compose --env-file .env -f docker/docker-compose.yml down    # Stop Docker services',
      );
    }
  }

  if (hasDb) {
    commands.push(
      '',
      '# Database (Drizzle ORM)',
      'pnpm --filter @packages/db db:push      # Push schema directly to database',
      'pnpm --filter @packages/db db:studio    # Launch visual Drizzle Studio GUI',
      'pnpm --filter @packages/db db:generate  # Generate migration SQL files',
    );
  }

  commands.push('```');

  return [
    `# CLAUDE.md ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Agent & Assistant Guide for ${projectName}`,
    '',
    'This file provides guidelines and architectural context for Claude Code and AI assistants working in this repository.',
    '',
    '## Technology Stack',
    ...stack,
    '',
    '## Workspace Structure',
    '```text',
    `${projectName}/`,
    'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ apps/',
    ...(hasServer
      ? [
          'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ server/             # Backend API service',
        ]
      : []),
    ...(webFramework && webFramework !== 'skip'
      ? [
          'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ web/                # Frontend application',
        ]
      : []),
    'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ packages/',
    ...(hasDb
      ? [
          'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ db/                 # Drizzle ORM client, schemas & migrations',
        ]
      : []),
    ...(hasAuth
      ? [
          'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ auth/               # Shared Better Auth server configuration (@packages/auth)',
        ]
      : []),
    'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ typescript/         # Shared TypeScript configs (@packages/typescript)',
    ...(hasDocker
      ? [
          'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ docker/                 # docker-compose.yml configuration',
        ]
      : []),
    ...(hasDockerScripts
      ? [
          'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ scripts/                # Helper scripts (docker.sh, docker.js)',
        ]
      : []),
    'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ .env                    # Monorepo single source of truth for secrets',
    'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ package.json            # Root workspace orchestrator',
    '```',
    '',
    '## Key Commands',
    ...commands,
    '',
    '## Core Architecture & Conventions',
    '1. **Environment Variables**:',
    '   - Each app and package manages its own `.env`, `.env.example`, and `.env.production` files.',
    '   - Read environment variables via standard `process.env` (or `import.meta.env` in Vite).',
    ...(hasDb
      ? [
          '2. **Database & Schema Rules**:',
          '   - All Drizzle schemas are defined in `packages/db/src/schema/`.',
          '   - Export tables and inferred types (`User`, `NewUser`) from `schema/index.ts`.',
          '   - Run `pnpm --filter @packages/db db:push` during prototyping or `db:generate` for migration files.',
        ]
      : []),
    ...(hasServer
      ? [
          '3. **Backend API Endpoints**:',
          '   - Root welcome/health: `GET /`',
          '   - Healthcheck: `GET /health`',
          '   - User resource: `GET /api/v1/user`',
        ]
      : []),
    '4. **TypeScript & Imports**:',
    '   - Strict mode is enforced across all packages.',
    '   - Monorepo packages use workspace dependencies (e.g. `@packages/db: "workspace:*"`).',
    '',
  ].join('\n');
}

export function generateAgentsMd(options: AgentDocsOptions): string {
  const { projectName } = options;

  return [
    `# AGENTS.md ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â Universal AI Agent Guidelines for ${projectName}`,
    '',
    'This document defines behavior rules, code conventions, and system architecture for AI agents (Cursor, Antigravity, Windsurf, Copilot, Codex) modifying this repository.',
    '',
    '## Project Overview',
    `This repository is a modern high-performance monorepo workspace scaffolded by Morax CLI.`,
    '',
    '## Agent Behavioral Rules',
    '- **Preserve Monorepo Isolation**: Keep dependencies localized to their appropriate `apps/` or `packages/` workspace.',
    '- **Never Break TypeScript Builds**: Run `pnpm lint` and ensure type-checking passes before proposing file modifications.',
    '- **Preserve Documentation & Comments**: Retain existing docstrings, explanatory comments, and configuration flags.',
    '- **Environment Variables**: Add new required variables to `.env.example` whenever adding a new environment variable.',
    '',
    '## Working with Workspaces',
    '- Execute workspace-targeted commands using `pnpm --filter <workspace-name> <command>`.',
    '- For all workspace-wide builds, run `pnpm build` from the monorepo root.',
    '- To add a package to a specific workspace: `pnpm --filter <workspace-name> add <package>`.',
    '',
    'For specific stack details and commands, refer to [`CLAUDE.md`](./CLAUDE.md) and [`README.md`](./README.md).',
    '',
  ].join('\n');
}

export async function setupAgentDocs(
  projectPath: string,
  options: AgentDocsOptions,
) {
  const claudeContent = generateClaudeMd(options);
  const agentsContent = generateAgentsMd(options);

  await fsPromises.writeFile(
    path.join(projectPath, 'CLAUDE.md'),
    claudeContent,
    'utf8',
  );
  await fsPromises.writeFile(
    path.join(projectPath, 'AGENTS.md'),
    agentsContent,
    'utf8',
  );
}
