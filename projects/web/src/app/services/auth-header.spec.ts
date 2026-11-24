import { withAuth } from './auth-header';

const authorization = (init: RequestInit) =>
  new Headers(init.headers).get('authorization');

describe('withAuth', () => {
  it('adds the token when signed in', () => {
    expect(authorization(withAuth(undefined, 'jwt'))).toBe(
      'Bearer jwt',
    );
  });

  it('adds nothing when signed out', () => {
    expect(authorization(withAuth({}, null))).toBeNull();
  });

  it('leaves preset credentials alone', () => {
    const seat = withAuth(
      { headers: { authorization: 'Seat abc' } },
      'jwt',
    );
    expect(authorization(seat)).toBe('Seat abc');
    const header = withAuth(
      { headers: { 'x-seat-token': 'abc' } },
      'jwt',
    );
    expect(authorization(header)).toBeNull();
  });

  it('marks JSON bodies', () => {
    const init = withAuth({ body: '{}', method: 'POST' }, null);
    expect(new Headers(init.headers).get('content-type')).toBe(
      'application/json',
    );
  });
});
