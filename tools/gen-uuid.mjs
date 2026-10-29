import { randomUUID } from 'node:crypto';

export function genUuid() {
  return randomUUID();
}

if (process.argv[1]?.endsWith('gen-uuid.mjs')) {
  console.log(genUuid());
}
