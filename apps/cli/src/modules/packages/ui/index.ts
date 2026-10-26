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

    // Detect React versions from apps/web/package.json if available
    let reactVersion = '19.3.0';
    let reactDomVersion = '19.3.0';
    let typesReactVersion = '^19.3.0';
    let typesReactDomVersion = '^19.3.0';

    try {
      const webPkgRaw = await fsPromises.readFile(
        path.join(webDir, 'package.json'),
        'utf8',
      );
      const webPkg = JSON.parse(webPkgRaw);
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

    // Initial package.json for @repo/ui
    const pkgJson = {
      name: '@repo/ui',
      version: '0.1.0',
      description: '',
      exports: {
        '.': './src/index.ts',
        './components/*': './src/components/*.tsx',
        './components/ui/*': './src/components/ui/*.tsx',
        './lib/*': './src/lib/*.ts',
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

    // Link @repo/ui into apps/web/package.json
    try {
      const webPkgPath = path.join(webDir, 'package.json');
      const webPkgRaw = await fsPromises.readFile(webPkgPath, 'utf8');
      const webPkg = JSON.parse(webPkgRaw);
      webPkg.dependencies = webPkg.dependencies || {};
      webPkg.dependencies['@repo/ui'] = 'workspace:*';
      await fsPromises.writeFile(
        webPkgPath,
        JSON.stringify(webPkg, null, 2),
        'utf8',
      );
    } catch {}

    s.stop(pc.green('✔ Initialized packages/ui directory and configuration'));

    // 4. Install shadcn related packages:
    // pnpm add shadcn class-variance-authority cn lucide-react tw-animate-css
    const sInstall = spinner();
    sInstall.start('Installing shadcn dependencies in packages/ui...');
    await runCommand(
      'pnpm add shadcn class-variance-authority cn lucide-react tw-animate-css',
      { cwd: uiDir },
    );
    await removeBunLockfiles(uiDir, projectPath);
    sInstall.stop(pc.green('✔ Installed shadcn dependencies in packages/ui'));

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
        '\n✔ Success: UI package (@repo/ui) configured successfully in packages/ui\n',
      ),
    );
  } catch (error: any) {
    s.stop(pc.red('✖ Failed: Setting up packages/ui failed'));
    console.error(pc.red(`Error details: ${error.message || error}`));
    throw error;
  }
}

export async function runUiSetup(projectPath: string) {
  try {
    await setupUiPackage({ projectPath });
  } catch (error: any) {
    console.error(pc.red(`\n✖ Failed: packages/ui setup failed`));
    console.error(pc.red(`Error details: ${error.message || error}\n`));
  }
}

export { promptUiPackage } from './prompts.js';
