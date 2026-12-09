type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type Logger = Record<LogLevel, (message: string, ...details: unknown[]) => void>;

export function createLogger(module: string): Logger {
  const prefix = `[FocusReader:${module}]`;

  return {
    debug: (message, ...details) => {
      if (!import.meta.env.PROD) console.debug(prefix, message, ...details);
    },
    info: (message, ...details) => {
      if (!import.meta.env.PROD) console.info(prefix, message, ...details);
    },
    warn: (message, ...details) => console.warn(prefix, message, ...details),
    error: (message, ...details) => console.error(prefix, message, ...details),
  };
}
