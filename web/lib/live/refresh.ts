import { after } from "next/server";
import { forget } from "@/lib/memo";
import { syncCatalog } from "./catalog";
import { syncFixtures } from "./fixtures";
import { syncCinemas } from "./osm";
import { syncShows } from "./shows";
import { isRunning } from "./sync-state";
import { syncMovies } from "./tmdb";

/** Brings a city's live data up to date: catalog, films, its cinemas and shows, and fixtures. */
export async function refreshCity(slug: string): Promise<void> {
  await syncCatalog();
  // Films and cinemas are independent; shows need both.
  await Promise.all([syncMovies(), syncCinemas(slug)]);
  await syncShows(slug);
  forget("movies:", "showtimes:", "venues:", "search:");
  await syncFixtures();
  forget("events:", "search:");
}

/**
 * Starts a refresh after the response is sent, so no visitor waits for an outside API. Pages
 * show what the database has now and pick up the new data on the next visit.
 */
export function refreshSoon(slug: string): void {
  try {
    after(() => refreshCity(slug).catch((err) => console.error("refresh failed", slug, err)));
  } catch {
    // Outside a request (scripts, tests): run it in the background.
    void refreshCity(slug).catch((err) => console.error("refresh failed", slug, err));
  }
}

/** True while this server is still loading a city's cinemas or shows. */
export const cityLoading = (slug: string) => isRunning(`cinemas:${slug}`) || isRunning(`shows:${slug}`) || isRunning("movies");
