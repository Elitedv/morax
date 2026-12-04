import fsPromises from 'fs/promises';
import path from 'path';
import { spinner } from '@clack/prompts';
import pc from 'picocolors';
import { runCommand, runInteractiveCommand } from '../../../utils/exec.js';
import { removeBunLockfiles } from '../../../utils/cleanBunLock.js';

export interface SetupUiOptions {
  projectPath: string;
}

export async function generateUiBarrel(uiDir: string) {
  const uiComponentsDir = path.join(uiDir, 'src', 'components', 'ui');
  const componentsDir = path.join(uiDir, 'src', 'components');
  const indexPath = path.join(uiDir, 'src', 'index.ts');

  const statements: string[] = ["export * from './lib/utils.js';"];

  try {
    const files = await fsPromises.readdir(uiComponentsDir);
    for (const file of files) {
      if (
        (file.endsWith('.tsx') || file.endsWith('.ts')) &&
        !file.startsWith('index.')
      ) {
        const basename = path.basename(file, path.extname(file));
        statements.push(`export * from './components/ui/${basename}.js';`);
      }
    }
  } catch {}

  try {
    const rootComponents = await fsPromises.readdir(componentsDir);
    for (const file of rootComponents) {
      if (
        (file.endsWith('.tsx') || file.endsWith('.ts')) &&
        !file.startsWith('index.')
      ) {
        const basename = path.basename(file, path.extname(file));
        if (
          !statements.some((s) => s.includes(`./components/${basename}.js`))
        ) {
          statements.push(`export * from './components/${basename}.js';`);
        }
      }
    }
  } catch {}

  await fsPromises.writeFile(indexPath, statements.join('\n') + '\n', 'utf8');
}

const ICON_LIBRARY_PACKAGES: Record<string, string[]> = {
  lucide: ['lucide-react'],
  hugeicons: ['@hugeicons/react', '@hugeicons/core-free-icons'],
  tabler: ['@tabler/icons-react'],
  phosphor: ['@phosphor-icons/react'],
  remixicon: ['@remixicon/react'],
  radix: ['@radix-ui/react-icons'],
};

const KNOWN_SHADCN_PACKAGES = new Set([
  'shadcn',
  'class-variance-authority',
  'tw-animate-css',
  'lucide-react',
  '@tabler/icons-react',
  '@phosphor-icons/react',
  '@remixicon/react',
  '@radix-ui/react-icons',
  'radix-ui',
  '@base-ui/react',
]);

/**
 * Collects shadcn-related runtime dependencies (icon libraries, UI primitives,
 * @fontsource/* fonts, cn, class-variance-authority, tw-animate-css) from apps/web
 * and components.json so packages/ui mirrors the user's chosen shadcn preset.
 */
function collectShadcnRuntimeDeps(
  webPkg: any,
  componentsConfig: any,
): string[] {
  const deps = new Set<string>([
    'shadcn',
    'class-variance-authority',
    'cn',
    'tw-animate-css',
  ]);

  const webAllDeps: Record<string, string> = {
    ...(webPkg?.dependencies || {}),
    ...(webPkg?.devDependencies || {}),
  };

  let hasIconPackage = false;
  for (const pkgName of Object.keys(webAllDeps)) {
    const isIconPkg =
      pkgName.startsWith('@hugeicons/') ||
      pkgName === 'lucide-react' ||
      pkgName === '@tabler/icons-react' ||
      pkgName === '@phosphor-icons/react' ||
      pkgName === '@remixicon/react' ||
      pkgName === '@radix-ui/react-icons';

    if (isIconPkg) {
      hasIconPackage = true;
      deps.add(pkgName);
    } else if (
      KNOWN_SHADCN_PACKAGES.has(pkgName) ||
      pkgName.startsWith('@radix-ui/') ||
      pkgName.startsWith('@fontsource/')
    ) {
      deps.add(pkgName);
    }
  }

  if (!hasIconPackage) {
    const iconLib = componentsConfig?.iconLibrary || 'lucide';
    const mapped = ICON_LIBRARY_PACKAGES[iconLib] || ['lucide-react'];
    for (const pkg of mapped) {
      deps.add(pkg);
    }
  }

  return Array.from(deps);
}

/**
 * Ensures apps/web compiles @packages/ui (Next.js transpilePackages) and scans
 * packages/ui/src for Tailwind v4 utility classes (@source directive).
 */
async function wireWebAppForUi(webDir: string) {
  // 1. Add transpilePackages: ['@packages/ui'] to next.config.* if present
  for (const configName of [
    'next.config.ts',
    'next.config.mjs',
    'next.config.js',
  ]) {
    const configPath = path.join(webDir, configName);
    try {
      const content = await fsPromises.readFile(configPath, 'utf8');
      if (content.includes('transpilePackages')) break;

      const updated = content.replace(
        /(const\s+nextConfig[^=]*=\s*\{|export\s+default\s+\{)/,
        `$1\n  transpilePackages: ['@packages/ui'],`,
      );
      if (updated !== content) {
        await fsPromises.writeFile(configPath, updated, 'utf8');
      }
      break;
    } catch {}
  }

  // 2. Add Tailwind v4 @source directive in apps/web CSS so @packages/ui classes are generated
  const cssCandidates = [
    path.join(webDir, 'src', 'app', 'globals.css'),
    path.join(webDir, 'app', 'globals.css'),
    path.join(webDir, 'src', 'index.css'),
    path.join(webDir, 'src', 'globals.css'),
  ];

  for (const cssPath of cssCandidates) {
    try {
      const cssContent = await fsPromises.readFile(cssPath, 'utf8');
      if (cssContent.includes('packages/ui')) break;

      const relativeToUi = path
        .relative(
          path.dirname(cssPath),
          path.join(webDir, '..', '..', 'packages', 'ui', 'src'),
        )
        .replace(/\\/g, '/');
      const sourceLine = `@source "${relativeToUi}/**/*.{ts,tsx}";`;

      const updatedCss = cssContent.replace(
        /(@import\s+["']tailwindcss["'];?)/,
        `$1\n${sourceLine}`,
      );
      if (updatedCss !== cssContent) {
        await fsPromises.writeFile(cssPath, updatedCss, 'utf8');
      }
      break;
    } catch {}
  }
}

export async function setupUiPackage(options: SetupUiOptions) {
  const { projectPath } = options;
  const uiDir = path.join(projectPath, 'packages', 'ui');
  const srcDir = path.join(uiDir, 'src');
  const libDir = path.join(srcDir, 'lib');
  const componentsDir = path.join(srcDir, 'components');
  const uiComponentsDir = path.join(componentsDir, 'ui');
  const webDir = path.join(projectPath, 'apps', 'web');

  const s = spinner();
  s.start('Scaffolding packages/ui directory structure...');

  try {
    // 1. Create directory structure
    await fsPromises.mkdir(uiDir, { recursive: true });
    await fsPromises.mkdir(srcDir, { recursive: true });
    await fsPromises.mkdir(libDir, { recursive: true });
    await fsPromises.mkdir(componentsDir, { recursive: true });
    await fsPromises.mkdir(uiComponentsDir, { recursive: true });

    // Detect React versions & shadcn-installed packages from apps/web/package.json
    let reactVersion = '19.3.0';
    let reactDomVersion = '19.3.0';
    let typesReactVersion = '^19.3.0';
    let typesReactDomVersion = '^19.3.0';
    let webPkg: any = null;

    try {
      const webPkgRaw = await fsPromises.readFile(
        path.join(webDir, 'package.json'),
        'utf8',
      );
      webPkg = JSON.parse(webPkgRaw);
      if (webPkg.dependencies?.react) {
        reactVersion = webPkg.dependencies.react;
      }
      if (webPkg.dependencies?.['react-dom']) {
        reactDomVersion = webPkg.dependencies['react-dom'];
      }
      if (webPkg.devDependencies?.['@types/react']) {
        typesReactVersion = webPkg.devDependencies['@types/react'];
      }
      if (webPkg.devDependencies?.['@types/react-dom']) {
        typesReactDomVersion = webPkg.devDependencies['@types/react-dom'];
      }
    } catch {}

    // 2. Put the exact same tsconfig from test1 packages/ui
    const tsconfig = {
      compilerOptions: {
        baseUrl: '.',
        paths: {
          '@/*': ['./src/*'],
        },
        target: 'ES2022',
        lib: ['dom', 'dom.iterable', 'esnext'],
        module: 'esnext',
        moduleResolution: 'bundler',
        jsx: 'react-jsx',
        strict: true,
        skipLibCheck: true,
        esModuleInterop: true,
        declaration: true,
        declarationMap: true,
        resolvePackageJsonImports: true,
      },
      include: ['src/**/*'],
      exclude: ['node_modules', 'dist'],
    };

    await fsPromises.writeFile(
      path.join(uiDir, 'tsconfig.json'),
      JSON.stringify(tsconfig, null, 2),
      'utf8',
    );

    // Initial package.json for @packages/ui
    const pkgJson = {
      name: '@packages/ui',
      version: '0.1.0',
      description: '',
      exports: {
        '.': './src/index.ts',
        './components/*': './src/components/*.tsx',
        './components/ui/*': './src/components/ui/*.tsx',
        './lib/*': './src/lib/*.ts',
        './globals.css': './src/globals.css',
        './styles/*': './src/styles/*.css',
      },
      scripts: {
        lint: 'biome check',
        format: 'biome format --write',
      },
      keywords: [],
      author: '',
      license: 'ISC',
      type: 'module',
      peerDependencies: {
        react: reactVersion,
        'react-dom': reactDomVersion,
      },
      devDependencies: {
        '@types/react': typesReactVersion,
        '@types/react-dom': typesReactDomVersion,
        typescript: '^5.9.3',
      },
    };

    await fsPromises.writeFile(
      path.join(uiDir, 'package.json'),
      JSON.stringify(pkgJson, null, 2),
      'utf8',
    );

    // 3. Move or copy components.json from apps/web to packages/ui
    const webComponentsJson = path.join(webDir, 'components.json');
    let componentsConfig: any = null;

    try {
      const raw = await fsPromises.readFile(webComponentsJson, 'utf8');
      componentsConfig = JSON.parse(raw);
      // Remove components.json from apps/web as it is moved into packages/ui
      await fsPromises.unlink(webComponentsJson).catch(() => {});
    } catch {}

    if (!componentsConfig) {
      // Default base-nova components.json matching test1
      componentsConfig = {
        $schema: 'https://ui.shadcn.com/schema.json',
        style: 'base-nova',
        rsc: false,
        tsx: true,
        tailwind: {
          config: '',
          css: 'src/globals.css',
          baseColor: 'neutral',
          cssVariables: true,
          prefix: '',
        },
        aliases: {
          components: '@/components',
          utils: '@/lib/utils',
          ui: '@/components/ui',
          lib: '@/lib',
          hooks: '@/hooks',
        },
        iconLibrary: 'lucide',
      };
    } else {
      // Ensure paths are aligned with packages/ui
      componentsConfig.tailwind = componentsConfig.tailwind || {};
      componentsConfig.tailwind.css = 'src/globals.css';
      componentsConfig.aliases = {
        ...(componentsConfig.aliases || {}),
        components: '@/components',
        utils: '@/lib/utils',
        ui: '@/components/ui',
        lib: '@/lib',
        hooks: '@/hooks',
      };
    }

    await fsPromises.writeFile(
      path.join(uiDir, 'components.json'),
      JSON.stringify(componentsConfig, null, 2),
      'utf8',
    );

    // Move or copy utils.ts into packages/ui/src/lib/utils.ts
    const possibleUtilsPaths = [
      path.join(webDir, 'src', 'lib', 'utils.ts'),
      path.join(webDir, 'lib', 'utils.ts'),
    ];

    let utilsContent = 'export { cn } from "cn";\n';
    for (const p of possibleUtilsPaths) {
      try {
        utilsContent = await fsPromises.readFile(p, 'utf8');
        break;
      } catch {}
    }

    await fsPromises.writeFile(
      path.join(libDir, 'utils.ts'),
      utilsContent,
      'utf8',
    );

    // Ensure apps/web has export { cn } from "cn" or keeps its utils
    const webLibDir = path.join(webDir, 'src', 'lib');
    try {
      await fsPromises.mkdir(webLibDir, { recursive: true });
      await fsPromises.writeFile(
        path.join(webLibDir, 'utils.ts'),
        utilsContent,
        'utf8',
      );
    } catch {}

    // Move or copy globals.css into packages/ui/src/globals.css
    const possibleGlobalsPaths = [
      path.join(webDir, 'src', 'app', 'globals.css'),
      path.join(webDir, 'app', 'globals.css'),
      path.join(webDir, 'src', 'globals.css'),
      path.join(webDir, 'src', 'index.css'),
    ];

    let globalsContent = '';
    for (const p of possibleGlobalsPaths) {
      try {
        globalsContent = await fsPromises.readFile(p, 'utf8');
        break;
      } catch {}
    }

    if (globalsContent) {
      await fsPromises.writeFile(
        path.join(srcDir, 'globals.css'),
        globalsContent,
        'utf8',
      );
    }

    // Link @packages/ui into apps/web/package.json
    try {
      const webPkgPath = path.join(webDir, 'package.json');
      const webPkgRaw = await fsPromises.readFile(webPkgPath, 'utf8');
      const webPkg = JSON.parse(webPkgRaw);
      webPkg.dependencies = webPkg.dependencies || {};
      webPkg.dependencies['@packages/ui'] = 'workspace:*';
      await fsPromises.writeFile(
        webPkgPath,
        JSON.stringify(webPkg, null, 2),
        'utf8',
      );
    } catch {}

    // Wire apps/web (transpilePackages for Next.js & Tailwind @source for UI components)
    await wireWebAppForUi(webDir);

    s.stop(pc.green('âœ” Initialized packages/ui directory and configuration'));

    // 4. Install shadcn-related dependencies mirrored from apps/web (icons, primitives, fonts, cn, tailwind)
    const runtimeDeps = collectShadcnRuntimeDeps(webPkg, componentsConfig);
    const sInstall = spinner();
    sInstall.start(
      'Installing shadcn & Tailwind dependencies in packages/ui...',
    );
    await runCommand(`pnpm add ${runtimeDeps.join(' ')}`, { cwd: uiDir });
    await runCommand('pnpm add -D tailwindcss', { cwd: uiDir });
    await removeBunLockfiles(uiDir, projectPath);
    sInstall.stop(
      pc.green('âœ” Installed shadcn & Tailwind dependencies in packages/ui'),
    );

    // 5. Interactive bunx shadcn add command
    console.log(
      pc.cyan(
        '\nStarting interactive shadcn component installation in packages/ui...\n',
      ),
    );
    console.log(
      pc.dim(
        'Use [Space] to select, [a] to select all, and [Enter] to submit.\n',
      ),
    );

    try {
      await runInteractiveCommand('bunx', ['shadcn@latest', 'add'], uiDir);
    } catch {
      // User might cancel or submit empty
    }
    await removeBunLockfiles(uiDir, projectPath);

    // Generate barrel export for packages/ui/src/index.ts
    await generateUiBarrel(uiDir);

    console.log(
      pc.green(
        '\nâœ” Success: UI package (@packages/ui) configured successfully in packages/ui\n',
      ),
    );
  } catch (error: any) {
    s.stop(pc.red('âœ– Failed: Setting up packages/ui failed'));
    console.error(pc.red(`Error details: ${error.message || error}`));
    throw error;
  }
}

export async function runUiSetup(projectPath: string) {
  try {
    await setupUiPackage({ projectPath });
  } catch (error: any) {
    console.error(pc.red(`\nâœ– Failed: packages/ui setup failed`));
    console.error(pc.red(`Error details: ${error.message || error}\n`));
  }
}

export { promptUiPackage } from './prompts.js';
