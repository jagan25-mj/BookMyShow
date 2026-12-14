import { api, ApiError, setSession } from '../api';

const json = (status: number, body: unknown) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);

describe('api client', () => {
  afterEach(() => {
    setSession(null);
    jest.restoreAllMocks();
  });

  it('sends the session token as a Bearer header', async () => {
    const f = jest.spyOn(globalThis, 'fetch').mockImplementation(() => json(200, { user: { id: 'u' }, unread: 0 }));
    setSession('tok.sig');
    await api.me();
    const init = f.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok.sig');
  });

  it('does not send the token on public calls', async () => {
    const f = jest.spyOn(globalThis, 'fetch').mockImplementation(() => json(200, { movies: [], events: [], venues: [] }));
    setSession('tok.sig');
    await api.search('over');
    expect((f.mock.calls[0][1] as RequestInit).headers).not.toHaveProperty('Authorization');
    expect(String(f.mock.calls[0][0])).toMatch(/\/api\/mobile\/search\?q=over$/);
  });

  it('turns server errors into ApiError with the stable code', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(() => json(409, { error: 'Someone else just took one of those seats.', code: 'SEAT_UNAVAILABLE' }));
    await expect(api.hold('e', [1])).rejects.toMatchObject({ status: 409, code: 'SEAT_UNAVAILABLE' });
  });

  it('reports no connection as offline', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new TypeError('Network request failed')));
    const e = await api.home().catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.offline).toBe(true);
  });

  it('signs out locally when the server rejects the token', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(() => json(401, { error: 'Please sign in.', code: 'AUTH_REQUIRED' }));
    const expired = jest.fn();
    setSession('tok.sig', expired);
    await expect(api.bookings()).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalled();
  });
});
