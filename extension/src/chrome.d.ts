// Minimal typings for the few chrome.* APIs this extension uses (avoids @types/chrome).
declare namespace chrome {
  namespace runtime {
    interface MessageSender {
      tab?: { id?: number; url?: string };
      id?: string;
      url?: string;
    }
    const id: string;
    function sendMessage(message: unknown): Promise<unknown>;
    function openOptionsPage(): Promise<void>;
    const onMessage: {
      addListener(
        cb: (
          message: unknown,
          sender: MessageSender,
          sendResponse: (r?: unknown) => void,
        ) => boolean | void,
      ): void;
    };
  }
  namespace tabs {
    function create(props: { url: string; active?: boolean }): Promise<unknown>;
  }
  namespace storage {
    const sync: {
      get(keys?: string[] | null): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      clear(): Promise<void>;
    };
  }
}
