import type { AddressInfo } from 'node:net';

// A tiny OIDC issuer for tests and tools: serves discovery and a
// JWKS, and mints RS256 ID tokens. Uses only erasable TypeScript so
// `node` can run it directly (tools/seed.mjs imports it).
import {
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from 'jose';
import { createServer } from 'node:http';

export interface FakeOidc {
  clientId: string;
  close(): Promise<void>;
  issuer: string;
  /** Signs an ID token; override claims to make bad ones. */
  mint(
    user?: { id?: string; name?: string; email?: string; },
    options?: {
      audience?: string;
      expiresIn?: string;
      key?: CryptoKey;
    },
  ): Promise<string>;
}

export async function startFakeOidc({
  clientId = 'acquire',
  port = 0,
}: {
  clientId?: string;
  port?: number;
} = {}): Promise<FakeOidc> {
  const { privateKey, publicKey } =
    await generateKeyPair('RS256');
  const jwk: JWK = {
    ...(await exportJWK(publicKey)),
    kid: 'fake',
    alg: 'RS256',
    use: 'sig',
  };
  let issuer = '';
  const server = createServer((request, response) => {
    const send = (body: unknown) => {
      response.setHeader('content-type', 'application/json');
      response.setHeader('access-control-allow-origin', '*');
      response.end(JSON.stringify(body));
    };
    if (request.url === '/.well-known/openid-configuration') {
      send({
        issuer,
        jwks_uri: `${issuer}/keys`,
      });
    } else if (request.url === '/keys') {
      send({ keys: [jwk] });
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  );
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    clientId,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
    issuer,
    mint: (user = {}, options = {}) =>
      new SignJWT({
        name: user.name ?? 'Hana',
        email: user.email,
      })
        .setProtectedHeader({ kid: 'fake', alg: 'RS256' })
        .setSubject(user.id ?? 'host1')
        .setIssuer(issuer)
        .setAudience(options.audience ?? clientId)
        .setIssuedAt()
        .setExpirationTime(options.expiresIn ?? '1h')
        .sign(options.key ?? privateKey),
  };
}
