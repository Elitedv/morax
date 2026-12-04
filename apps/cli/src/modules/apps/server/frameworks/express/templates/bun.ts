import { renderExpressTemplate } from './node.js';

export function renderExpressBunTemplate(hasDb: boolean): string {
  return renderExpressTemplate(hasDb, 'bun');
}
