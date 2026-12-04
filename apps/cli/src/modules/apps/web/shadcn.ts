import { confirm, text } from '@clack/prompts';
import pc from 'picocolors';
import handleCancel from '../../../utils/isCancel.js';
import { removeBunLockfiles } from '../../../utils/cleanBunLock.js';
import fsPromises from 'fs/promises';
import path from 'path';
import { runInteractiveCommand } from '../../../utils/exec.js';

export async function promptShadcn() {
  return await confirm({
    message:
      'Do you want to setup shadcn UI in your Next.js website (apps/web)?',
    initialValue: true,
  });
}

/**
 * Prompts for an optional custom shadcn UI preset code and runs
 * `bunx shadcn@latest init` for the specified template ('vite' | 'next').
 */
export async function initShadcnInteractive(
  targetDir: string,
  template: 'vite' | 'next',
) {
  const hasPreset = await confirm({
    message: 'Do you have a custom shadcn UI preset code?',
    initialValue: false,
  });
  handleCancel(hasPreset);

  let presetCode = '';
  if (hasPreset) {
    const enteredPreset = await text({
      message: 'Enter your custom shadcn UI preset code:',
      placeholder: 'e.g. 123456',
      validate: (val) => {
        if (!val || !val.trim()) return 'Preset code cannot be empty';
        return;
      },
    });
    handleCancel(enteredPreset);
    presetCode = (enteredPreset as string).trim();
  }

  const args = ['shadcn@latest', 'init'];
  if (presetCode) {
    args.push('--preset', presetCode);
  }
  args.push('--template', template);

  console.log(pc.cyan('\nStarting interactive shadcn UI initialization...'));
  await runInteractiveCommand('bunx', args, targetDir);
}

export async function setupShadcn(projectPath: string, isMonorepo = true) {
  const webDir = isMonorepo
    ? path.join(projectPath, 'apps', 'web')
    : projectPath;

  await initShadcnInteractive(webDir, 'next');

  // Clean up any stray bun lockfiles
  await removeBunLockfiles(webDir, projectPath);
}

export async function runShadcnSetup(projectPath: string, isMonorepo = true) {
  // Ensure the Next.js frontend actually exists
  const webDir = isMonorepo
    ? path.join(projectPath, 'apps', 'web')
    : projectPath;
  try {
    await fsPromises.access(webDir);
  } catch {
    // Next.js app was not generated, skip shadcn setup
    return;
  }

  const shadcnPrompt = await promptShadcn();

  handleCancel(shadcnPrompt);

  if (shadcnPrompt) {
    try {
      await setupShadcn(projectPath, isMonorepo);
      console.log(
        pc.green(
          isMonorepo
            ? '\n✔ Success: shadcn UI successfully initialized in apps/web\n'
            : '\n✔ Success: shadcn UI successfully initialized at root\n',
        ),
      );
    } catch (error: any) {
      console.error(pc.red(`\n✖ Failed: shadcn UI setup failed`));
      console.error(pc.red(`Error details: ${error.message || error}\n`));
      process.exit(1);
    }
  }
}
