import { spawnSync } from 'child_process';
import { existsSync } from 'fs';

/** True when `py` (a path or a command on PATH, such as `python`) runs. */
export const pythonRuns = (py: string): boolean => !!py && spawnSync(py, ['--version']).status === 0;

/**
 * The Python used to build real packs in tests: PACK_PYTHON, else PYTHON (the same variable `npm run test:import:emulator` reads).
 * It must have backend/requirements.txt installed. Returns '' when neither is set.
 */
export function packPython(env: NodeJS.ProcessEnv = process.env): string {
  return env.PACK_PYTHON || env.PYTHON || '';
}

/** Throws a clear error (never a silent skip) when the interpreter or the real register is missing. */
export function requirePackPython(xlsx: string, env: NodeJS.ProcessEnv = process.env): string {
  const py = packPython(env);
  if (!pythonRuns(py))
    throw new Error(`This suite builds the real packs and needs a Python with backend/requirements.txt installed. Set PACK_PYTHON (or PYTHON) to its path, e.g. PACK_PYTHON=/path/to/venv/bin/python. Got: ${py || '(unset)'}`);
  if (!existsSync(xlsx)) throw new Error(`Missing ${xlsx}: the real register is needed for this suite.`);
  return py;
}
