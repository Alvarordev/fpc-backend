import type { NextFunction, Request, Response } from 'express';
import { cookieOriginGuard } from './cookie-origin-guard';

function run(request: Partial<Request>) {
  const guard = cookieOriginGuard(['https://app.example'], ['access_token']);
  const next = jest.fn() as NextFunction;
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const response = { status } as unknown as Response;
  guard({ headers: {}, ...request } as Request, response, next);
  return { next, status };
}

describe('cookieOriginGuard', () => {
  it('lets safe methods through', () => {
    const { next } = run({ method: 'GET', cookies: { access_token: 'x' } });
    expect(next).toHaveBeenCalled();
  });

  it('rejects a cookie-authenticated write from another origin', () => {
    const { next, status } = run({
      method: 'POST',
      cookies: { access_token: 'x' },
      headers: { origin: 'https://evil.example' },
    });
    expect(next).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(403);
  });

  it('rejects a cookie-authenticated write without origin', () => {
    const { next } = run({ method: 'PATCH', cookies: { access_token: 'x' } });
    expect(next).not.toHaveBeenCalled();
  });

  it('accepts a cookie-authenticated write from the allowed origin', () => {
    const { next } = run({
      method: 'POST',
      cookies: { access_token: 'x' },
      headers: { origin: 'https://app.example' },
    });
    expect(next).toHaveBeenCalled();
  });

  it('ignores requests that use a bearer token or no session cookie', () => {
    expect(
      run({ method: 'POST', headers: { authorization: 'Bearer t' } }).next,
    ).toHaveBeenCalled();
    expect(run({ method: 'POST' }).next).toHaveBeenCalled();
  });
});
