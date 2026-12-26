import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

rmSync(resolve(process.cwd(), 'docs', 'studio-assets'), { recursive: true, force: true });
