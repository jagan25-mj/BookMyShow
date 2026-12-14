import { appPathFor } from '../deep-links';

describe('appPathFor', () => {
  it.each([
    ['https://grandstand-82jz.onrender.com/events/womens-t20-final', '/event/womens-t20-final'],
    ['https://grandstand-82jz.onrender.com/movies/the-last-over?city=chennai', '/movie/the-last-over'],
    ['https://grandstand-82jz.onrender.com/book/50f501fa-803b-4981-ac2e-8872aa174d9c', '/book/50f501fa-803b-4981-ac2e-8872aa174d9c'],
    ['https://grandstand-82jz.onrender.com/bookings/GS-594EA1A6?new=1', '/booking/GS-594EA1A6'],
    ['https://grandstand-82jz.onrender.com/bookings', '/tickets'],
    ['https://grandstand-82jz.onrender.com/app', '/'],
    ['grandstand://events/womens-t20-final', '/event/womens-t20-final'],
    ['grandstand://bookings/GS-594EA1A6', '/booking/GS-594EA1A6'],
    ['/movies/the-last-over', '/movie/the-last-over'],
    ['/event/abc', '/event/abc'],
    ['/bookings/not-a-ref', '/tickets'],
    ['/events/../../etc', '/'],
    ['/admin', '/'],
    ['', '/'],
  ])('%s → %s', (input, out) => {
    expect(appPathFor(input)).toBe(out);
  });
});
