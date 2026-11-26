export interface ShutdownDeps {
  closeServer: () => Promise<void>;
  closePool: () => Promise<void>;
  log: {
    info: (obj: object, msg: string) => void;
    warn: (obj: object, msg: string) => void;
    error: (obj: object, msg: string) => void;
  };
  exit: (code: number) => void;
  graceMs: number;
}

export function createShutdownHandler(
  deps: ShutdownDeps,
): (signal: string) => Promise<void> {
  let shuttingDown = false;

  return async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) {
      deps.log.warn({ signal }, 'Shutdown already in progress');
      return;
    }
    shuttingDown = true;

    deps.log.info({ signal }, 'Shutting down');

    const forceExit = setTimeout(() => {
      deps.log.error({ signal }, 'Graceful shutdown timed out; forcing exit');
      deps.exit(1);
    }, deps.graceMs);
    forceExit.unref();

    try {
      await deps.closeServer();
      deps.log.info({ signal }, 'HTTP server closed');

      await deps.closePool();
      deps.log.info({ signal }, 'Database pool closed');

      clearTimeout(forceExit);
      deps.exit(0);
    } catch (error) {
      deps.log.error({ err: error, signal }, 'Error during shutdown');
      clearTimeout(forceExit);
      deps.exit(1);
    }
  };
}

