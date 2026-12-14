import { countdown, dateTimeLabel, istDate, rupees } from '../format';

describe('format', () => {
  it('prints rupees with Indian grouping', () => {
    expect(rupees(67000)).toBe('₹670');
    expect(rupees(1080)).toBe('₹10.80');
    expect(rupees(12345600)).toBe('₹1,23,456');
    expect(rupees(0)).toBe('₹0');
  });
  it('shows times in India', () => {
    expect(dateTimeLabel('2027-01-10T09:30:00Z')).toBe('Sun, 10 Jan · 3:00 PM');
    expect(istDate('2027-01-10T20:00:00Z')).toBe('2027-01-11');
  });
  it('counts down as m:ss', () => {
    expect(countdown(65)).toBe('1:05');
  });
});
