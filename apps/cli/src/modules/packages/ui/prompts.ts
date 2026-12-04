import { confirm } from '@clack/prompts';
import pc from 'picocolors';
import handleCancel from '../../../utils/isCancel.js';

export async function promptUiPackage(): Promise<boolean> {
  const result = await confirm({
    message: `Do you want to setup the UI package in ${pc.cyan('packages/ui')}? ${pc.dim('(@packages/ui: shadcn, Radix & Tailwind)')}`,
    initialValue: true,
  });

  handleCancel(result);
  return Boolean(result);
}
