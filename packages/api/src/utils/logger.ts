const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 } as const;

type LogLevel = keyof typeof LEVELS;

const currentLevel: LogLevel = (process.env.LOG_LEVEL as LogLevel) ||
  (process.env.NODE_ENV === 'production' ? 'warn' : 'debug');

function shouldLog(level: LogLevel): boolean {
  return LEVELS[level] >= LEVELS[currentLevel];
}

export const logger = {
  debug: (msg: string, ...args: unknown[]) => { if (shouldLog('debug')) console.log(msg, ...args); },
  info:  (msg: string, ...args: unknown[]) => { if (shouldLog('info'))  console.log(msg, ...args); },
  warn:  (msg: string, ...args: unknown[]) => { if (shouldLog('warn'))  console.warn(msg, ...args); },
  error: (msg: string, ...args: unknown[]) => { if (shouldLog('error')) console.error(msg, ...args); },
};
