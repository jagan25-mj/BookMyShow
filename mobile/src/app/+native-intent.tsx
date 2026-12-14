import { appPathFor } from '@/lib/deep-links';

/** Every link that opens the app (website links and grandstand://) goes through here. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    return appPathFor(path);
  } catch {
    return '/';
  }
}
