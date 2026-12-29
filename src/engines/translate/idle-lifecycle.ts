export interface IdleLifecycle {
  touch(): void;
  clear(): void;
  flush(): Promise<void>;
}

export function createIdleLifecycle(
  timeoutMs: number,
  onDispose: () => Promise<void> | void,
): IdleLifecycle {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const touch = (): void => {
    clear();
    timer = setTimeout(() => {
      timer = null;
      void onDispose();
    }, timeoutMs);
  };

  const flush = async (): Promise<void> => {
    clear();
    await onDispose();
  };

  return { touch, clear, flush };
}
