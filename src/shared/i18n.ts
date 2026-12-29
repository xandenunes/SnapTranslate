type BrowserLike = {
  i18n?: {
    getMessage?: (messageName: string, substitutions?: string | string[]) => string;
  };
};

export function t(key: string, substitutions?: string | string[], fallback?: string): string {
  const api = (globalThis as { browser?: BrowserLike }).browser;
  try {
    const message = api?.i18n?.getMessage?.(key, substitutions);
    if (message && message.length > 0) {
      return message;
    }
  } catch {
    // Fall back safely when running outside a WebExtension runtime.
  }
  return fallback ?? key;
}
