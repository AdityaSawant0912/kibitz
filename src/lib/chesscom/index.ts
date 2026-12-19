import { createClient } from "./client";

/** App-wide client. Phase 2 swaps the memory cache for IndexedDB. */
export const chesscom = createClient();
export * from "./normalize";
