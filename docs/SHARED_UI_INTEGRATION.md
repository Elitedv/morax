# Shared UI Package Integration Guide (`@repo/ui`)

## Integrating Shadcn CLI with Interactive Component Shell into Morax CLI

This document is the engineering specification and step-by-step implementation guide for integrating the **Shared UI Package** (`@repo/ui` inside `packages/ui`) into the **Morax CLI** (`apps/cli`).

Unlike static templates, this integration adheres strictly to **Morax Guideline #2 ("Official CLI Delegation over Custom Re-Implementation")**: it delegates component generation directly to official **`shadcn`**, launching an **interactive `bunx shadcn add` shell** during workspace bootstrapping so developers can select and install any component directly from the official registry.

---

## Table of Contents

1. [Architectural Overview & Philosophy](#1-architectural-overview--philosophy)
2. [Target Package Architecture (`packages/ui`)](#2-target-package-architecture-packagesui)
3. [Configuration Files Specification](#3-configuration-files-specification)
   - [`packages/ui/package.json`](#a-packagesuipackagejson)
   - [`packages/ui/tsconfig.json`](#b-packagesuitsconfigjson)
   - [`packages/ui/components.json`](#c-packagesuicomponentsjson)
4. [Step-by-Step CLI Implementation in `apps/cli`](#4-step-by-step-cli-implementation-in-appscli)
   - [Step 1: Update CLI Types (`types/options.ts`)](#step-1-update-cli-types-typesoptionsts)
   - [Step 2: Create UI Interactive Prompts (`prompts.ts`)](#step-2-create-ui-interactive-prompts-promptsts)
   - [Step 3: Implement Scaffolder & Interactive Shell (`index.ts`)](#step-3-implement-scaffolder--interactive-shell-indexts)
   - [Step 4: Dynamic Barrel Exporter (`barrel.ts`)](#step-4-dynamic-barrel-exporter-barrelts)
   - [Step 5: Consumer Application Wiring (`apps/web`)](#step-5-consumer-application-wiring-appsweb)
   - [Step 6: Integrate with Core Runner (`core/runner.ts`)](#step-6-integrate-with-core-runner-corerunnerts)
   - [Step 7: Update Monorepo Docs Generator (`workspace/docs.ts`)](#step-7-update-monorepo-docs-generator-workspacedocsts)
5. [Complete Source Code for the UI Module](#5-complete-source-code-for-the-ui-module)
6. [Testing & Verification Runbook](#6-testing--verification-runbook)
7. [Troubleshooting & Edge Cases](#7-troubleshooting--edge-cases)

---

## 1. Architectural Overview & Philosophy

### Why Shadcn CLI Delegation?

In standard monorepos, shared UI packages frequently become outdated because maintainers hardcode component templates. When Radix UI or Tailwind releases major updates, static templates break.

Morax bridges this gap by delegating directly to the official `shadcn` CLI:

```
[User runs create-morax]
       │
       ▼
 1. Workspace Bootstrapping (Root, Apps, DB, Auth)
       │
       ▼
 2. Prompt: "Configure shared UI package? (@repo/ui)"
       │
       ▼ (If Yes)
 3. Scaffold packages/ui baseline
    • Generate package.json (@repo/ui with subpath exports)
    • Generate tsconfig.json extending @config/typescript
    • Generate components.json (monorepo paths for shadcn)
       │
       ▼
 4. Execute `bunx shadcn@latest init` (Headless/Preset or Interactive)
       │
       ▼
 5. Launch Interactive Shell: `bunx shadcn@latest add`
    • Spawns interactive CLI with inherited stdio (TTY)
    • Developer selects components (Button, Dialog, Card, Sheet, etc.)
    • Shadcn downloads code and installs peer dependencies
       │
       ▼
 6. Automatic Barrel Re-Exporting
    • Scans packages/ui/src/components/*.tsx
    • Dynamically writes packages/ui/src/index.ts
       │
       ▼
 7. Consumer Application Wiring (apps/web)
    • Injects "@repo/ui": "workspace:*" into apps/web/package.json
    • Injects Tailwind v4 @source / v3 content scanning rule
    • Syncs CSS theme variables into apps/web/src/app/globals.css
    • Configures transpilePackages in next.config.mjs
```

### Zero-Build Symlinks

- **No Build Daemons**: `packages/ui` requires no build step (`tsup` / `tsc --watch`).
- **Source Transpilation**: Next.js (Turbopack/Webpack) and Vite transpile TypeScript source files on the fly.
- **Fast HMR**: Modifications made to any shared component hot-reload instantaneously in consumer apps.

---

## 2. Target Package Architecture (`packages/ui`)

When initialized by the Morax CLI, `packages/ui` exhibits the following directory structure:

```text
packages/ui/
├── src/
│   ├── components/             # Components added via `bunx shadcn add`
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── dialog.tsx
│   │   └── ...
│   ├── lib/
│   │   └── utils.ts            # cn() helper (clsx + tailwind-merge)
│   ├── hooks/                  # Custom hooks created by shadcn (e.g. use-toast)
│   └── index.ts                # Auto-generated barrel re-exporting all components
├── components.json             # Shadcn configuration file targeting this package
├── package.json                # @repo/ui package manifest
└── tsconfig.json               # Extends @config/typescript base config
```

---

## 3. Configuration Files Specification

### A. `packages/ui/package.json`

```json
{
  "name": "@repo/ui",
  "version": "1.0.0",
  "description": "Shared component library powered by shadcn, Radix UI, and Tailwind CSS",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": {
    ".": {
      "types": "./src/index.ts",
      "default": "./src/index.ts"
    },
    "./components/*": {
      "types": "./src/components/*.tsx",
      "default": "./src/components/*.tsx"
    },
    "./lib/*": {
      "types": "./src/lib/*.ts",
      "default": "./src/lib/*.ts"
    }
  },
  "scripts": {
    "typecheck": "tsc --noEmit",
    "ui:add": "bunx shadcn@latest add"
  },
  "dependencies": {
    "@radix-ui/react-slot": "^1.1.2",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "lucide-react": "^1.16.0",
    "tailwind-merge": "^3.0.2"
  },
  "devDependencies": {
    "@config/typescript": "workspace:*",
    "@types/react": "^19.0.10",
    "@types/react-dom": "^19.0.4",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "typescript": "^5.7.3"
  },
  "peerDependencies": {
    "react": "^18.0.0 || ^19.0.0",
    "react-dom": "^18.0.0 || ^19.0.0"
  }
}
```

### B. `packages/ui/tsconfig.json`

```json
{
  "extends": "@config/typescript/tsconfig.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["DOM", "DOM.Iterable", "ESNext"],
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    },
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

### C. `packages/ui/components.json`

The `components.json` file is what tells `shadcn` that `packages/ui` is the target destination for component generation:

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "default",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/globals.css",
    "baseColor": "zinc",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
```

---

## 4. Step-by-Step CLI Implementation in `apps/cli`

### Step 1: Update CLI Types (`types/options.ts`)

Add `setupSharedUi` and `uiComponentMode` to [`apps/cli/src/types/options.ts`](file:///c:/Users/runak/Coding/Development/morax/apps/cli/src/types/options.ts):

```typescript
export type UiComponentMode = 'interactive' | 'recommended' | 'skip';

export interface WorkspaceAnswers {
  name: string;
  projectPath: string;
  gitInitialized: boolean;
  selectedApps: ('web' | 'server')[];
  serverRuntime?: ServerRuntime;
  db: DbSelection;
  setupRedis: boolean;
  setupSharedUi?: boolean; // <-- Configure packages/ui
  uiComponentMode?: UiComponentMode; // <-- Interactive shell vs Recommended baseline
  linter: LinterType;
  formatter: FormatterType;
  gitHook: GitHookType;
  includeTypescript: boolean;
}
```

---

### Step 2: Create UI Interactive Prompts (`prompts.ts`)

Create `apps/cli/src/modules/packages/ui/prompts.ts`:

```typescript
import { confirm, select } from '@clack/prompts';
import pc from 'picocolors';
import handleCancel from '../../../utils/isCancel.js';
import type { UiComponentMode } from '../../../types/options.js';

export async function promptSharedUi(): Promise<boolean> {
  const result = await confirm({
    message: `Configure shared UI library in ${pc.cyan('packages/ui')}? ${pc.dim('(@repo/ui: shadcn, Radix & Tailwind)')}`,
    initialValue: true,
  });

  handleCancel(result);
  return Boolean(result);
}

export async function promptUiComponents(): Promise<UiComponentMode> {
  const choice = await select({
    message: 'How would you like to add shadcn components to packages/ui?',
    options: [
      {
        value: 'interactive',
        label: 'Interactive Shell (Recommended)',
        hint: 'Launches "bunx shadcn add" so you can pick any components',
      },
      {
        value: 'recommended',
        label: 'Recommended Starter Pack',
        hint: 'Installs button, card, input, dialog, and dropdown-menu',
      },
      {
        value: 'skip',
        label: 'Empty UI Library',
        hint: 'Scaffold package only; add components later via "pnpm ui:add"',
      },
    ],
    initialValue: 'interactive',
  });

  handleCancel(choice);
  return choice as UiComponentMode;
}
```

---

### Step 3: Implement Scaffolder & Interactive Shell (`index.ts`)

Create `apps/cli/src/modules/packages/ui/index.ts`.

Key points of this implementation:

1. Spawns `runInteractiveCommand` using **`bunx shadcn@latest add`** with `stdio: 'inherit'`.
2. Cleans up any leftover `bun.lock` or `bun.lockb` files using `removeBunLockfiles`.
3. Runs the dynamic barrel generator to re-export newly added components.

```typescript
import fsPromises from 'fs/promises';
import path from 'path';
import { spinner } from '@clack/prompts';
import pc from 'picocolors';
import { runCommand, runInteractiveCommand } from '../../../utils/exec.js';
import { removeBunLockfiles } from '../../../utils/cleanBunLock.js';
import { generateUiBarrelExports } from './barrel.js';
import { linkUiToWebApp } from './link.js';
import type { WebFramework, UiComponentMode } from '../../../types/options.js';

export interface SetupSharedUiOptions {
  projectPath: string;
  webFramework: WebFramework;
  componentMode: UiComponentMode;
}

export async function setupSharedUi(options: SetupSharedUiOptions) {
  const { projectPath, webFramework, componentMode } = options;
  const uiDir = path.join(projectPath, 'packages', 'ui');
  const srcDir = path.join(uiDir, 'src');
  const libDir = path.join(srcDir, 'lib');
  const componentsDir = path.join(srcDir, 'components');

  const s = spinner();
  s.start('Scaffolding packages/ui and configuring shadcn...');

  try {
    // 1. Create directories
    await fsPromises.mkdir(componentsDir, { recursive: true });
    await fsPromises.mkdir(libDir, { recursive: true });

    // 2. Write packages/ui/package.json
    const pkg = {
      name: '@repo/ui',
      version: '1.0.0',
      description:
        'Shared component library powered by shadcn, Radix UI, and Tailwind CSS',
      private: true,
      type: 'module',
      main: './src/index.ts',
      types: './src/index.ts',
      exports: {
        '.': {
          types: './src/index.ts',
          default: './src/index.ts',
        },
        './components/*': {
          types: './src/components/*.tsx',
          default: './src/components/*.tsx',
        },
        './lib/*': {
          types: './src/lib/*.ts',
          default: './src/lib/*.ts',
        },
      },
      scripts: {
        typecheck: 'tsc --noEmit',
        'ui:add': 'bunx shadcn@latest add',
      },
      dependencies: {
        '@radix-ui/react-slot': '^1.1.2',
        'class-variance-authority': '^0.7.1',
        clsx: '^2.1.1',
        'lucide-react': '^1.16.0',
        'tailwind-merge': '^3.0.2',
      },
      devDependencies: {
        '@config/typescript': 'workspace:*',
        '@types/react': '^19.0.10',
        '@types/react-dom': '^19.0.4',
        react: '^19.0.0',
        'react-dom': '^19.0.0',
        typescript: '^5.7.3',
      },
      peerDependencies: {
        react: '^18.0.0 || ^19.0.0',
        'react-dom': '^18.0.0 || ^19.0.0',
      },
    };
    await fsPromises.writeFile(
      path.join(uiDir, 'package.json'),
      JSON.stringify(pkg, null, 2),
      'utf8',
    );

    // 3. Write packages/ui/tsconfig.json
    const tsconfig = {
      extends: '@config/typescript/tsconfig.json',
      compilerOptions: {
        jsx: 'react-jsx',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['DOM', 'DOM.Iterable', 'ESNext'],
        baseUrl: '.',
        paths: {
          '@/*': ['./src/*'],
        },
        skipLibCheck: true,
      },
      include: ['src'],
    };
    await fsPromises.writeFile(
      path.join(uiDir, 'tsconfig.json'),
      JSON.stringify(tsconfig, null, 2),
      'utf8',
    );

    // 4. Write packages/ui/components.json (Official shadcn schema)
    const componentsConfig = {
      $schema: 'https://ui.shadcn.com/schema.json',
      style: 'default',
      rsc: true,
      tsx: true,
      tailwind: {
        config: '',
        css: 'src/globals.css',
        baseColor: 'zinc',
        cssVariables: true,
        prefix: '',
      },
      aliases: {
        components: '@/components',
        utils: '@/lib/utils',
        ui: '@/components',
        lib: '@/lib',
        hooks: '@/hooks',
      },
      iconLibrary: 'lucide',
    };
    await fsPromises.writeFile(
      path.join(uiDir, 'components.json'),
      JSON.stringify(componentsConfig, null, 2),
      'utf8',
    );

    // 5. Write src/lib/utils.ts (The cn() helper needed by all shadcn components)
    const utilsContent = `import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`;
    await fsPromises.writeFile(
      path.join(libDir, 'utils.ts'),
      utilsContent,
      'utf8',
    );

    s.stop(pc.green('✔ Initialized packages/ui with shadcn components.json'));

    // =========================================================================
    // 6. Interactive Component Installation Shell via `bunx shadcn add`
    // =========================================================================
    if (componentMode === 'interactive') {
      console.log(
        pc.cyan('\nLaunching interactive shadcn component shell...\n'),
      );
      console.log(
        pc.dim(
          'Use [Space] to select, [a] to select all, and [Enter] to submit.\n',
        ),
      );

      // Launch interactive command targeting packages/ui
      await runInteractiveCommand('bunx', ['shadcn@latest', 'add'], uiDir);
      await removeBunLockfiles(uiDir, projectPath);
    } else if (componentMode === 'recommended') {
      const sAdd = spinner();
      sAdd.start(
        'Installing recommended shadcn primitives (button, card, input, dialog)...',
      );
      await runCommand(
        'bunx shadcn@latest add button card input dialog dropdown-menu --yes',
        { cwd: uiDir, silent: true },
      );
      await removeBunLockfiles(uiDir, projectPath);
      sAdd.stop(pc.green('✔ Installed recommended shadcn components'));
    }

    // 7. Dynamically generate barrel export in src/index.ts
    await generateUiBarrelExports(uiDir);

    // 8. Link @repo/ui into apps/web
    if (webFramework !== 'skip') {
      await linkUiToWebApp(projectPath, webFramework);
    }
  } catch (error: any) {
    s.stop(pc.red('✖ Failed: Setting up packages/ui failed'));
    throw error;
  }
}
```

---

### Step 4: Dynamic Barrel Exporter (`barrel.ts`)

Create `apps/cli/src/modules/packages/ui/barrel.ts`:

Whenever components are added or removed, this scanner automatically inspects all `.tsx` files in `packages/ui/src/components/` and produces a clean barrel export in `packages/ui/src/index.ts`:

```typescript
import fsPromises from 'fs/promises';
import path from 'path';

export async function generateUiBarrelExports(uiDir: string) {
  const componentsDir = path.join(uiDir, 'src', 'components');
  const indexPath = path.join(uiDir, 'src', 'index.ts');

  let exportStatements: string[] = ["export * from './lib/utils.js';\n"];

  try {
    const files = await fsPromises.readdir(componentsDir);
    const tsxFiles = files.filter(
      (f) =>
        (f.endsWith('.tsx') || f.endsWith('.ts')) && !f.startsWith('index.'),
    );

    for (const file of tsxFiles) {
      const basename = path.basename(file, path.extname(file));
      exportStatements.push(`export * from './components/${basename}.js';`);
    }
  } catch {
    // If components folder is empty or not yet generated
  }

  await fsPromises.writeFile(
    indexPath,
    exportStatements.join('\n') + '\n',
    'utf8',
  );
}
```

---

### Step 5: Consumer Application Wiring (`apps/web`)

Create `apps/cli/src/modules/packages/ui/link.js`:

```typescript
import fsPromises from 'fs/promises';
import path from 'path';
import type { WebFramework } from '../../../types/options.js';

export async function linkUiToWebApp(
  projectPath: string,
  webFramework: WebFramework,
) {
  const webDir = path.join(projectPath, 'apps', 'web');

  // 1. Inject "@repo/ui": "workspace:*" into apps/web/package.json
  const pkgPath = path.join(webDir, 'package.json');
  try {
    const raw = await fsPromises.readFile(pkgPath, 'utf8');
    const pkg = JSON.parse(raw);
    pkg.dependencies = pkg.dependencies || {};
    pkg.dependencies['@repo/ui'] = 'workspace:*';
    await fsPromises.writeFile(pkgPath, JSON.stringify(pkg, null, 2), 'utf8');
  } catch {}

  // 2. Configure Next.js transpilePackages in next.config.mjs / next.config.ts
  if (webFramework === 'nextjs') {
    await configureNextTranspile(webDir);
  }

  // 3. Configure Tailwind CSS Source Scanning
  await configureTailwindScan(webDir, webFramework);
}

async function configureNextTranspile(webDir: string) {
  const configNames = ['next.config.mjs', 'next.config.js', 'next.config.ts'];
  for (const name of configNames) {
    const filePath = path.join(webDir, name);
    try {
      let content = await fsPromises.readFile(filePath, 'utf8');
      if (!content.includes('transpilePackages')) {
        content = content.replace(
          /const nextConfig = {/,
          "const nextConfig = {\n  transpilePackages: ['@repo/ui'],",
        );
        await fsPromises.writeFile(filePath, content, 'utf8');
        break;
      }
    } catch {}
  }
}

async function configureTailwindScan(
  webDir: string,
  webFramework: WebFramework,
) {
  // A. Check for Tailwind v4 CSS (@source directive)
  const cssPaths = [
    path.join(webDir, 'src', 'app', 'globals.css'), // Next.js App Router
    path.join(webDir, 'src', 'index.css'), // Vite / Next.js
  ];

  for (const cssPath of cssPaths) {
    try {
      let css = await fsPromises.readFile(cssPath, 'utf8');
      if (!css.includes('@source')) {
        const sourceRule =
          '\n@source "../../../packages/ui/src/**/*.{ts,tsx}";\n';
        css = `${sourceRule}${css}`;
        await fsPromises.writeFile(cssPath, css, 'utf8');
        return;
      }
    } catch {}
  }

  // B. Check for Tailwind v3 Config (tailwind.config.ts / js)
  const configPaths = [
    path.join(webDir, 'tailwind.config.ts'),
    path.join(webDir, 'tailwind.config.js'),
  ];

  for (const configPath of configPaths) {
    try {
      let config = await fsPromises.readFile(configPath, 'utf8');
      if (!config.includes('packages/ui')) {
        config = config.replace(
          /content:\s*\[/,
          "content: [\n    '../../packages/ui/src/**/*.{ts,tsx}',",
        );
        await fsPromises.writeFile(configPath, config, 'utf8');
        return;
      }
    } catch {}
  }
}
```

---

### Step 6: Integrate with Core Runner (`core/runner.ts`)

Open [`apps/cli/src/core/runner.ts`](file:///c:/Users/runak/Coding/Development/morax/apps/cli/src/core/runner.ts) and add the UI step right after Step 2 (`webFramework`):

```typescript
// Import UI prompts and setup function
import {
  promptSharedUi,
  promptUiComponents,
} from '../modules/packages/ui/prompts.js';
import { setupSharedUi } from '../modules/packages/ui/index.js';

// ... Inside runWorkspaceScaffolder ...

// =========================================================================
// STEP 2: Frontend Web Application (Ask -> Setup)
// =========================================================================
const webFramework = await addWeb(projectPath);

// =========================================================================
// STEP 2.5: Shared UI Component Library (@repo/ui)
// =========================================================================
let shouldSetupUi = false;
if (webFramework !== 'skip') {
  shouldSetupUi = await promptSharedUi();
  if (shouldSetupUi) {
    const componentMode = await promptUiComponents();
    await setupSharedUi({
      projectPath,
      webFramework,
      componentMode,
    });
  }
}
```

---

### Step 7: Update Monorepo Docs Generator (`workspace/docs.ts`)

In [`apps/cli/src/modules/workspace/docs.ts`](file:///c:/Users/runak/Coding/Development/morax/apps/cli/src/modules/workspace/docs.ts), add `hasSharedUi` to `ProjectDocsOptions` and document `@repo/ui`:

```typescript
// Inside docs/ARCHITECTURE.md generation:
...(hasSharedUi
  ? [
      '  - **`@repo/ui`**: Shared component library powered by shadcn, Radix UI primitives, and Tailwind CSS.',
    ]
  : []),

// Inside Dependency Flow diagram:
// apps/web ──► @repo/ui
// apps/web ──► @repo/env
```

---

## 5. Complete Source Code for the UI Module

All code for this feature lives in:
`apps/cli/src/modules/packages/ui/`

- [`prompts.ts`](#step-2-create-ui-interactive-prompts-promptsts)
- [`index.ts`](#step-3-implement-scaffolder--interactive-shell-indexts)
- [`barrel.ts`](#step-4-dynamic-barrel-exporter-barrelts)
- [`link.ts`](#step-5-consumer-application-wiring-appsweb)

---

## 6. Testing & Verification Runbook

### 1. Build the Updated CLI Bundle

From the repository root:

```bash
pnpm --filter create-morax build
```

### 2. Link the Binary Globally

```bash
cd apps/cli
npm link --force
```

### 3. Run the Interactive Wizard

Open a clean directory (e.g. `C:\tmp`) and run:

```bash
create-morax
```

1. Enter monorepo name: `my-shadcn-monorepo`
2. Select **Next.js** for `apps/web`.
3. When prompted:
   ```text
   ✔ Configure shared UI library in packages/ui? … Yes
   ✔ How would you like to add shadcn components to packages/ui? › Interactive Shell (Recommended)
   ```
4. Observe the interactive `shadcn` CLI shell:
   ```text
   ✔ Which components would you like to add?
   ❯ [ ] accordion
     [ ] alert
     [x] button
     [x] card
     [x] dialog
     [x] input
   ```
5. Select components with the spacebar and press Enter.
6. Verify that `shadcn` fetches the components directly from its registry.
7. Confirm that `packages/ui/src/index.ts` automatically lists all selected components:
   ```typescript
   export * from './lib/utils.js';
   export * from './components/button.js';
   export * from './components/card.js';
   export * from './components/dialog.js';
   export * from './components/input.js';
   ```

### 4. Verify in `apps/web`

Navigate into `my-shadcn-monorepo`:

```bash
cd my-shadcn-monorepo
pnpm install
```

Open `apps/web/src/app/page.tsx` and import the components:

```tsx
import { Button, Card, CardHeader, CardTitle, CardContent } from '@repo/ui';

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-[380px]">
        <CardHeader>
          <CardTitle>Morax Monorepo UI</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-zinc-500">
            Rendered seamlessly from <code>@repo/ui</code>.
          </p>
          <Button className="w-full">Click Me</Button>
        </CardContent>
      </Card>
    </main>
  );
}
```

Run `pnpm dev` and verify that the page renders with full Tailwind typography, button states, and card styling.

---

## 7. Troubleshooting & Edge Cases

| Issue                                                               | Cause                                                                          | Solution                                                                                                                                                                                                     |
| :------------------------------------------------------------------ | :----------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Terminal freezes or garbled characters during `bunx shadcn add`** | Stdio was piped rather than inherited in child process.                        | Ensure `runInteractiveCommand` is used with `stdio: 'inherit'` and `shell: true`.                                                                                                                            |
| **`@repo/ui` components have no styles (plain HTML)**               | Tailwind did not scan `packages/ui` source files during CSS build.             | Verify that `@source "../../../packages/ui/src/**/*.{ts,tsx}";` is present in `apps/web/src/app/globals.css` (Tailwind v4) or `'../../packages/ui/src/**/*.{ts,tsx}'` in `tailwind.config.ts` (Tailwind v3). |
| **`Cannot find module '@/lib/utils'` inside `packages/ui`**         | `baseUrl` and path aliases were not configured in `packages/ui/tsconfig.json`. | Ensure `packages/ui/tsconfig.json` contains `"baseUrl": "."` and `"paths": { "@/*": ["./src/*"] }`.                                                                                                          |
| **React 19 vs React 18 peer dependency mismatch**                   | A consumer app or shadcn component strictly requires React 19 or 18.           | `packages/ui/package.json` specifies `"peerDependencies": { "react": "^18.0.0 \|\| ^19.0.0" }` to accept either version.                                                                                     |
| **Next.js build fails with "You may need an appropriate loader"**   | Next.js does not transpile packages outside `apps/web` by default.             | Ensure `transpilePackages: ['@repo/ui']` is set in `next.config.mjs`.                                                                                                                                        |
