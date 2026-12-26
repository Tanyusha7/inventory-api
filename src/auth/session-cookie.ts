import type { CookieOptions, Request, Response } from "express";
import { SESSION_LIFETIME_MS } from "./sessions.js";

const NAME = "session";

const OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
};

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(NAME, token, { ...OPTIONS, maxAge: SESSION_LIFETIME_MS });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(NAME, OPTIONS);
}

/** Tokens are base64url, so the cookie value needs no decoding. */
export function readSessionCookie(req: Request): string | undefined {
  const prefix = `${NAME}=`;
  return req.headers.cookie
    ?.split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}
