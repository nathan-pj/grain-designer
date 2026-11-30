import path from 'node:path';
import os from 'node:os';
export const studioHome = path.resolve(process.env.GRAIN_HOME || path.join(os.homedir(), '.grain-designer'));
