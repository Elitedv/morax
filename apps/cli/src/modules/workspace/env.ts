import fsPromises from 'fs/promises';
import path from 'path';
import type { DbSelection, WebFramework } from '../../types/options.js';

export interface RootEnvOptions {
  db?: DbSelection;
  redis?: boolean;
  hasServer?: boolean;
  hasAuth?: boolean;
  webFramework?: WebFramework;
}

async function writeEnvSet(
  targetDir: string,
  devContent: string,
  prodContent?: string,
) {
  await fsPromises.mkdir(targetDir, { recursive: true });
  await fsPromises.writeFile(path.join(targetDir, '.env'), devContent, 'utf8');
  await fsPromises.writeFile(
    path.join(targetDir, '.env.example'),
    devContent,
    'utf8',
  );
  if (prodContent !== undefined) {
    await fsPromises.writeFile(
      path.join(targetDir, '.env.production'),
      prodContent,
      'utf8',
    );
  }
}

function getDbEnvLines(db?: DbSelection): string[] {
  if (!db || db.orm !== 'drizzle') return [];
  if (db.dialect === 'sqlite') {
    return ['# SQLite Database', 'DB_FILE_NAME=file:local.db', ''];
  }
  if (db.postgresProvider === 'neon') {
    return [
      '# Neon PostgreSQL Database',
      'DATABASE_URL=postgresql://username:password@ep-sample.us-east-2.aws.neon.tech/neondb?sslmode=require',
      '',
    ];
  }
  return [
    '# PostgreSQL Database',
    'DATABASE_URL=postgresql://morax:morax@127.0.0.1:5432/morax_db',
    '',
  ];
}

export async function setupRootEnv(
  projectPath: string,
  options: RootEnvOptions = {},
) {
  const { db, redis, hasServer, hasAuth, webFramework } = options;
  const isPostgresDocker =
    db?.orm === 'drizzle' &&
    db.dialect === 'postgresql' &&
    db.postgresProvider === 'docker';

  // 1. apps/server (.env, .env.example, .env.production)
  if (hasServer) {
    const serverLines = [
      '# Server Configuration',
      'PORT=3001',
      '',
      ...getDbEnvLines(db),
    ];
    if (redis) {
      serverLines.push('# Redis', 'REDIS_URL=redis://127.0.0.1:6379', '');
    }
    if (hasAuth) {
      serverLines.push(
        '# Better Auth',
        'BETTER_AUTH_SECRET=secret-morax-auth-key-change-in-production',
        'BETTER_AUTH_URL=http://localhost:3001',
        '',
        '# CORS & Trusted Origins (JSON array or comma-separated URLs)',
        'CORS_ORIGIN=http://localhost:5173',
        'CLIENT_URL=["http://localhost:5173", "http://localhost:3000"]',
        '',
        '# Social Providers',
        'GOOGLE_CLIENT_ID=google-client-id',
        'GOOGLE_CLIENT_SECRET=google-client-secret',
        '# GITHUB_CLIENT_ID=',
        '# GITHUB_CLIENT_SECRET=',
        '',
        '# Cookie domain for cross-subdomain cookies (Optional)',
        '# COOKIE_DOMAIN=.localhost',
        '',
      );
    }

    const serverProdLines = [
      '# Production Server Configuration',
      'NODE_ENV=production',
      'PORT=3001',
      '',
      ...(db?.orm === 'drizzle'
        ? [
            '# Production Database',
            db.dialect === 'sqlite' ? 'DB_FILE_NAME=' : 'DATABASE_URL=',
            '',
          ]
        : []),
      ...(redis ? ['# Production Redis', 'REDIS_URL=', ''] : []),
      ...(hasAuth
        ? [
            '# Production Better Auth',
            'BETTER_AUTH_SECRET=',
            'BETTER_AUTH_URL=https://api.example.com',
            'CORS_ORIGIN=https://example.com',
            'CLIENT_URL=["https://example.com"]',
            'GOOGLE_CLIENT_ID=',
            'GOOGLE_CLIENT_SECRET=',
            '# COOKIE_DOMAIN=.example.com',
            '',
          ]
        : []),
    ];

    await writeEnvSet(
      path.join(projectPath, 'apps', 'server'),
      serverLines.join('\n'),
      serverProdLines.join('\n'),
    );
  }

  // 2. apps/web (.env, .env.example, .env.production)
  if (webFramework && webFramework !== 'skip') {
    const isNext = webFramework === 'nextjs';
    const prefix = isNext ? 'NEXT_PUBLIC_' : 'VITE_';
    const webLines = [
      `# ${isNext ? 'Next.js' : 'Vite React'} Frontend`,
      `${prefix}API_URL=http://localhost:3001`,
      ...(hasAuth ? [`${prefix}BETTER_AUTH_URL=http://localhost:3001`] : []),
      '',
    ];
    const webProdLines = [
      `# Production ${isNext ? 'Next.js' : 'Vite React'} Frontend`,
      `${prefix}API_URL=https://api.example.com`,
      ...(hasAuth ? [`${prefix}BETTER_AUTH_URL=https://api.example.com`] : []),
      '',
    ];

    await writeEnvSet(
      path.join(projectPath, 'apps', 'web'),
      webLines.join('\n'),
      webProdLines.join('\n'),
    );
  }

  // 3. packages/db (.env, .env.example for Drizzle Kit CLI)
  if (db?.orm === 'drizzle') {
    const dbLines = getDbEnvLines(db);
    await writeEnvSet(
      path.join(projectPath, 'packages', 'db'),
      dbLines.join('\n'),
    );
  }

  // 4. Root Docker Compose .env (only when Docker Postgres or Redis is configured)
  if (isPostgresDocker || redis) {
    const dockerLines = [
      '# Docker Compose Infrastructure',
      ...(isPostgresDocker
        ? [
            'POSTGRES_USER=morax',
            'POSTGRES_PASSWORD=morax',
            'POSTGRES_DB=morax_db',
            'POSTGRES_PORT=5432',
            '',
          ]
        : []),
      ...(redis ? ['REDIS_PORT=6379', ''] : []),
    ];
    await writeEnvSet(projectPath, dockerLines.join('\n'));
  }
}
