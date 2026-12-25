# 2. Session-based authentication with a cookie

Date: 2026-12-25

Status: accepted

## Context

The API needs authentication for Admins and Employees. The only client is a web frontend on the same origin as the API. We must be able to cut off a logged-in Account at once, without waiting for a token to expire.

## Decision

- After a successful login, the server creates a session row in the database and sends its token in a cookie.
- The token is 32 random bytes. The database stores only its SHA-256 hash, so a leaked database gives no live sessions.
- A session lives 7 days from login and is never extended. An expired session is rejected and deleted when it arrives.
- To invalidate a session, delete its row. One Account may have several sessions.
- The cookie is `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, with a 7-day `Max-Age`. Together with JSON-only request bodies, `SameSite=Strict` is our CSRF protection; there are no CSRF tokens.
- Every route requires authentication unless it is listed as public. The public routes are `GET /health` and `POST /auth/login`.

## Considered options

- **Stateless JWT.** No database lookup per request, but a token cannot be revoked before it expires without a deny list, which is a session table by another name.
- **Token in the `Authorization` header.** Fits mobile or third-party clients, which we do not have. A cookie keeps the token out of JavaScript.

## Consequences

- Every authenticated request reads the session table. This is cheap with SQLite in one process.
- A frontend on another origin, or a non-browser client, would need a change: CORS with credentials and `SameSite=None`, or a header-based token.
- Browsers drop `Secure` cookies on plain-HTTP origins other than `localhost`.
