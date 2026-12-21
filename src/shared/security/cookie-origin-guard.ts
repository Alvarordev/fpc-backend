import type { NextFunction, Request, Response } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function requestOrigin(request: Request): string | null {
  const origin = request.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) return origin;
  const referer = request.headers.referer;
  if (typeof referer !== 'string' || referer.length === 0) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export function cookieOriginGuard(
  allowedOrigins: string[],
  cookieNames: string[],
) {
  const allowed = new Set(allowedOrigins);
  return (request: Request, response: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(request.method)) return next();
    if (request.headers.authorization) return next();
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const usesSessionCookie = cookieNames.some((name) =>
      Boolean(cookies?.[name]),
    );
    if (!usesSessionCookie) return next();
    const origin = requestOrigin(request);
    if (origin && allowed.has(origin)) return next();
    response.status(403).json({
      statusCode: 403,
      message: 'Origen no permitido.',
    });
  };
}
