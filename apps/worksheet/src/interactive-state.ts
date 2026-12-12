import { bytes, emptyState, exact, validateState } from '../../security-lab/src/contract.ts';
import type { Field, State } from '../../security-lab/src/contract.ts';

export const interactiveManifest: Field[] = Array.from({ length: 16 }, (_, index) => ({
  id: `storage-${index}`, kind: 'text', options: []
}));
export interface InteractiveState {
  storage: [string, string][];
  controls: [string, string | boolean | string[]][];
  report: string;
}
const limit = 128 * 1024;
export function validateInteractive(value: unknown): InteractiveState {
  if (!exact(value, ['storage', 'controls', 'report']) || !Array.isArray(value.storage)
    || !Array.isArray(value.controls) || typeof value.report !== 'string'
    || value.storage.length > 1024 || value.controls.length > 1024
    || bytes(JSON.stringify(value)) > limit) throw Error('INTERACTIVE_STATE');
  for (const entries of [value.storage, value.controls]) {
    const keys = new Set<string>();
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string'
        || keys.has(entry[0]) || bytes(entry[0]) > 1024) throw Error('INTERACTIVE_STATE');
      keys.add(entry[0]);
      const field = entry[1];
      if (entries === value.storage ? typeof field !== 'string'
        : typeof field !== 'string' && typeof field !== 'boolean'
          && !(Array.isArray(field) && field.length <= 1024 && field.every(item => typeof item === 'string'))) throw Error('INTERACTIVE_STATE');
    }
  }
  return value as InteractiveState;
}
export function packInteractive(value: InteractiveState): State {
  validateInteractive(value);
  const input = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (let offset = 0; offset < input.length; offset += 8192) binary += String.fromCharCode(...input.subarray(offset, offset + 8192));
  const encoded = btoa(binary);
  const state = emptyState(interactiveManifest);
  state.fields.forEach((field, index) => { field.value = encoded.slice(index * 12288, (index + 1) * 12288); });
  return validateState(state, interactiveManifest);
}
export function unpackInteractive(state: State): InteractiveState {
  const encoded = validateState(state, interactiveManifest).fields.map(field => field.value).join('');
  if (!encoded) return { storage: [], controls: [], report: '' };
  const binary = atob(encoded);
  if (binary.length > limit || btoa(binary) !== encoded) throw Error('INTERACTIVE_STATE');
  return validateInteractive(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, char => char.charCodeAt(0)))));
}
