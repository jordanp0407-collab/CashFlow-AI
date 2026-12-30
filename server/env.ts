let workerEnv: Record<string, any> = {};

export function setRuntimeEnv(env: Record<string, any> | undefined | null): void {
  workerEnv = env || {};
}

export function envGet(key: string): string | undefined {
  const value = workerEnv[key];
  if (typeof value === 'string') return value;
  if (typeof process !== 'undefined' && process.env) return process.env[key];
  return undefined;
}
