/**
 * Adds the host's ID token to a request, unless the caller already
 * supplied credentials (a seat token or its own Authorization
 * header), which must reach the server untouched.
 */
export function withAuth(
  init: RequestInit | undefined,
  token: null | string,
): RequestInit {
  const headers = new Headers(init?.headers);
  if (init?.body) {
    headers.set('content-type', 'application/json');
  }
  const preset =
    headers.has('authorization') || headers.has('x-seat-token');
  if (token && !preset) {
    headers.set('authorization', `Bearer ${token}`);
  }
  return { ...init, headers };
}
