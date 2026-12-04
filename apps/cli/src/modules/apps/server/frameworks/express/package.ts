import type { ServerRuntime } from '../../types.js';

export function getExpressDependencies(): string[] {
  return ['express', 'cors'];
}

export function getExpressDevDependencies(runtime: ServerRuntime): string[] {
  const common = [
    '@types/express',
    '@types/cors',
    'tsdown',
    'tsx',
    'typescript@latest',
  ];
  if (runtime === 'bun') {
    return [...common, '@types/bun'];
  }
  return [...common, '@types/node'];
}

export function getExpressScripts(runtime: ServerRuntime, linter?: string) {
  const scripts: Record<string, string> = {
    dev: 'tsx watch --env-file=.env src/index.ts',
    build: 'tsdown',
    start: runtime === 'bun' ? 'bun dist/index.js' : 'node dist/index.js',
    check: 'tsc --noEmit',
  };

  if (linter === 'biome') {
    scripts.lint = 'biome lint .';
  } else if (linter === 'oxlint') {
    scripts.lint = 'oxlint .';
  }

  return scripts;
}
