import { dbArchiveCache } from "@/lib/db";
import { createClient } from "./client";

/** App-wide client, archive responses cached in IndexedDB (spec §4.1). */
export const chesscom = createClient({
  cache: typeof indexedDB !== "undefined" ? dbArchiveCache() : undefined,
});
export * from "./normalize";
