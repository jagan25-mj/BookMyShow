import { loadVenueList, venueParam } from '../data/venue';
import { escapeHtml } from './labels';

const SPORT_LABEL: Record<string, string> = { football: 'Football', cricket: 'Cricket', basketball: 'Basketball', f1: 'Formula 1', cinema: 'Cinema' };

/**
 * A select in the top bar listing every venue, grouped by sport. Choosing one reloads the page
 * on that venue (bookings are a demo kept in memory, so they don't carry over).
 */
export async function mountVenuePicker(host: HTMLElement): Promise<void> {
  const list = await loadVenueList();
  if (!list || list.venues.length < 2) return;
  const current = venueParam() ?? list.current;
  const sports = [...new Set(list.venues.map((v) => v.sport))];
  host.innerHTML = `
    <label class="venue-pick">
      <span class="sr-only">Venue</span>
      <select id="venue-select">
        ${sports
          .map(
            (sport) => `<optgroup label="${escapeHtml(SPORT_LABEL[sport] ?? sport)}">${list.venues
              .filter((v) => v.sport === sport)
              .map((v) => `<option value="${escapeHtml(v.id)}"${v.id === current ? ' selected' : ''}>${escapeHtml(v.name)}</option>`)
              .join('')}</optgroup>`,
          )
          .join('')}
      </select>
    </label>`;
  host.querySelector<HTMLSelectElement>('#venue-select')!.addEventListener('change', (e) => {
    const id = (e.target as HTMLSelectElement).value;
    const url = new URL(location.href);
    url.hash = '';
    if (id === list.current) url.searchParams.delete('venue');
    else url.searchParams.set('venue', id);
    location.assign(url.toString());
  });
}
