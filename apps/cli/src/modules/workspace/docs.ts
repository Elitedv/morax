import fsPromises from 'fs/promises';
import path from 'path';

export interface ProjectDocsOptions {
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
  hasAuth?: boolean;
  hasSharedUi?: boolean;
}

export async function setupProjectDocs(
  projectPath: string,
  options: ProjectDocsOptions,
) {
  const docsDir = path.join(projectPath, 'docs');
  await fsPromises.mkdir(docsDir, { recursive: true });

  const {
    projectName,
    hasServer,
    serverFramework,
    serverRuntime,
    hasDb,
    dbDialect,
    postgresProvider,
    hasDocker,
    hasDockerScripts,
    dockerServices,
    webFramework,
    hasAuth,
    hasSharedUi,
  } = options;

  // 1. docs/ARCHITECTURE.md
  const architectureMd = [
    `# Architecture Overview ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â ${projectName}`,
    '',
    'This document outlines the high-level architecture and workspace structure of this monorepo.',
    '',
    '## Workspace Strategy',
    'This project uses **pnpm workspaces** to orchestrate applications and shared libraries within a single repository:',
    '',
    '- **`apps/`**: Consumer applications and deployable services.',
    ...(hasServer
      ? [
          `  - **\`server\`**: Backend API built with ${serverFramework ?? 'Express'} (${serverRuntime ?? 'Node.js'}).`,
        ]
      : []),
    ...(webFramework && webFramework !== 'skip'
      ? [
          `  - **\`web\`**: Frontend user interface built with ${webFramework === 'nextjs' ? 'Next.js' : 'Vite React'}.`,
        ]
      : []),
    '- **`packages/`**: Shared internal libraries consumed across applications.',
    ...(hasDb
      ? [
          `  - **\`@packages/db\`**: Centralized database schemas, migrations, and Drizzle ORM client.`,
        ]
      : []),
    ...(hasAuth
      ? [
          `  - **\`@packages/auth\`**: Centralized Better Auth server instance and configuration.`,
        ]
      : []),
    ...(hasSharedUi
      ? [
          '  - **`@packages/ui`**: Shared UI component library powered by shadcn, Radix UI primitives, and Tailwind CSS.',
        ]
      : []),
    '  - **`@packages/typescript`**: Shared `tsconfig.json` base presets ensuring uniform compilation.',
    ...(hasDocker
      ? [
          '- **`docker/`**: Container configurations for local databases and caching infrastructure.',
        ]
      : []),
    ...(hasDockerScripts
      ? [
          '- **`scripts/`**: Container helper scripts (`docker.sh`, `docker.js`).',
        ]
      : []),
    '',
    '## Dependency Flow',
    '```text',
    ...(hasSharedUi
      ? [
          'apps/web ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬â€œÃ‚Âº @packages/ui',
        ]
      : []),
    ...(hasServer && hasDb ? ['apps/server -> @packages/db'] : []),
    '```',
    '',
    'Internal workspace dependencies are linked using pnpm workspace protocols (`workspace:*`).',
    '',
  ].join('\n');
  await fsPromises.writeFile(
    path.join(docsDir, 'ARCHITECTURE.md'),
    architectureMd,
    'utf8',
  );

  // 2. docs/DATABASE.md (if database is configured)
  if (hasDb) {
    const dbMd = [
      `# Database Architecture (@packages/db)`,
      '',
      `The database layer uses **Drizzle ORM** with **${dbDialect === 'sqlite' ? 'SQLite (LibSQL)' : `PostgreSQL (${postgresProvider ?? 'Docker'})`}**.`,
      '',
      '## Structure',
      '```text',
      'packages/db/',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ src/',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ schema/             # Drizzle table schemas and type definitions',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ index.ts',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ client.ts           # Initialized Drizzle client instance',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ index.ts            # Public library exports',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ drizzle/                # Generated SQL migration files',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ drizzle.config.ts       # Drizzle Kit configuration',
      '```',
      '',
      '## Common Commands',
      '```bash',
      'pnpm --filter @packages/db db:push      # Push schema changes directly to the database',
      'pnpm --filter @packages/db db:generate  # Generate migration SQL files in drizzle/',
      'pnpm --filter @packages/db db:migrate   # Apply migration files',
      'pnpm --filter @packages/db db:studio    # Open visual Drizzle Studio inspector',
      '```',
      '',
      '## Importing the Database Client',
      '```typescript',
      "import { db, users } from '@packages/db';",
      '',
      'const allUsers = await db.select().from(users);',
      '```',
      '',
    ].join('\n');
    await fsPromises.writeFile(path.join(docsDir, 'DATABASE.md'), dbMd, 'utf8');
  }

  // 3. docs/SERVER.md (if server is configured)
  if (hasServer) {
    const serverMd = [
      `# Backend Server (apps/server)`,
      '',
      `High-performance backend API built with **${serverFramework ?? 'Express'}** on the **${serverRuntime ?? 'Node.js'}** runtime.`,
      '',
      '## Standard Endpoints',
      '| Method | Route | Description |',
      '| :--- | :--- | :--- |',
      '| `GET` | `/` | Service welcome message and status verification |',
      '| `GET` | `/health` | Uptime and health check endpoint for monitoring |',
      '| `GET` | `/api/v1/user` | User endpoint (queries `@packages/db` or returns sample user) |',
      '',
      '## Running Locally',
      '```bash',
      'pnpm --filter server dev     # Start development server with hot-reload',
      'pnpm --filter server build   # Build distribution bundle',
      'pnpm --filter server start   # Run production bundle',
      '```',
      '',
    ].join('\n');
    await fsPromises.writeFile(
      path.join(docsDir, 'SERVER.md'),
      serverMd,
      'utf8',
    );
  }

  // 4. docs/DOCKER.md (if docker is configured)
  if (hasDocker) {
    const dockerMd = [
      `# Docker Infrastructure`,
      '',
      'Local container infrastructure managed via Docker Compose.',
      '',
      '## Configured Services',
      ...(dockerServices?.postgres
        ? [
            '- **PostgreSQL**: Accessible at `localhost:5432` with credentials from `.env`.',
          ]
        : []),
      ...(dockerServices?.redis
        ? ['- **Redis**: Accessible at `localhost:6379`.']
        : []),
      '',
      '## Commands',
      ...(hasDockerScripts
        ? [
            '```bash',
            '# Local infrastructure commands',
            './scripts/docker.sh infra-up       # Start all services in the background',
            './scripts/docker.sh infra-down     # Stop all container services',
            ...(dockerServices?.postgres
              ? [
                  './scripts/docker.sh postgres-up   # Start PostgreSQL container only',
                  './scripts/docker.sh postgres-down # Stop PostgreSQL container only',
                ]
              : []),
            ...(dockerServices?.redis
              ? [
                  './scripts/docker.sh redis-up      # Start Redis container only',
                  './scripts/docker.sh redis-down    # Stop Redis container only',
                ]
              : []),
            '```',
          ]
        : [
            '```bash',
            '# Direct Docker Compose commands',
            'docker compose --env-file .env -f docker/docker-compose.yml up -d      # Start all services',
            'docker compose --env-file .env -f docker/docker-compose.yml down       # Stop all services',
            'docker compose --env-file .env -f docker/docker-compose.yml ps         # Check status',
            'docker compose --env-file .env -f docker/docker-compose.yml logs -f    # View logs',
            ...(dockerServices?.postgres
              ? [
                  'docker compose --env-file .env -f docker/docker-compose.yml --profile postgres up -d  # Postgres only',
                ]
              : []),
            ...(dockerServices?.redis
              ? [
                  'docker compose --env-file .env -f docker/docker-compose.yml --profile redis up -d     # Redis only',
                ]
              : []),
            '```',
          ]),
      '',
      'Docker Compose automatically loads root variables using `--env-file .env`.',
      '',
    ].join('\n');
    await fsPromises.writeFile(
      path.join(docsDir, 'DOCKER.md'),
      dockerMd,
      'utf8',
    );
  }

  // 6. docs/WEB.md (if web application is configured)
  if (webFramework && webFramework !== 'skip') {
    const webMd = [
      `# Frontend Application (apps/web)`,
      '',
      `Modern frontend user interface built with **${webFramework === 'nextjs' ? 'Next.js (App Router)' : 'React (Vite)'}**.`,
      '',
      '## Styling & Components',
      '- **Tailwind CSS v4**: Theme tokens and utility classes.',
      '- **shadcn UI & Lucide Icons**: Accessible, pre-styled UI components.',
      '',
      '## Commands',
      '```bash',
      'pnpm --filter web dev     # Launch local development server',
      'pnpm --filter web build   # Build production static/SSR output',
      '```',
      '',
    ].join('\n');
    await fsPromises.writeFile(path.join(docsDir, 'WEB.md'), webMd, 'utf8');
  }

  // 7. docs/AUTH.md (if Better Auth is configured)
  if (hasAuth) {
    const authMd = [
      `# Authentication Architecture (@packages/auth)`,
      '',
      'Type-safe authentication and session management powered by **Better Auth** with **Drizzle ORM**.',
      '',
      '## Structure',
      '```text',
      'packages/auth/',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ src/',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ…â€œÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ index.ts        # Server auth instance: betterAuth({...})',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬Å¡   ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ origins.ts      # Allowed trusted CORS origins',
      'ÃƒÂ¢Ã¢â‚¬ÂÃ¢â‚¬ÂÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ package.json',
      '```',
      '',
      '## Server Mounting',
      serverFramework === 'hono'
        ? [
            'Better Auth is mounted on the Hono backend at `/api/auth/**`:',
            '```typescript',
            "import { auth } from '@packages/auth';",
            '',
            "app.on(['POST', 'GET'], '/api/auth/**', (c) => auth.handler(c.req.raw));",
            '```',
          ].join('\n')
        : [
            'Better Auth is mounted on the Express backend at `/api/auth/*`:',
            '```typescript',
            "import { auth } from '@packages/auth';",
            "import { toNodeHandler } from 'better-auth/node';",
            '',
            "app.all('/api/auth/*', toNodeHandler(auth));",
            '```',
          ].join('\n'),
      '',
      '## Database Schemas',
      'Better Auth tables are declared in `packages/db/src/schema/auth.ts` and exported via `@packages/db`:',
      '- `user`: User profiles and verification flags',
      '- `session`: Active authenticated user sessions',
      '- `account`: OAuth and credential login links',
      '- `verification`: Email verification and password reset tokens',
      '',
    ].join('\n');
    await fsPromises.writeFile(path.join(docsDir, 'AUTH.md'), authMd, 'utf8');
  }
}
