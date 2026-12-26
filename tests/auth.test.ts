import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { ADMIN, login, loginAsNewAdmin, openTestDb } from "./helpers.js";

const DAY_MS = 24 * 60 * 60 * 1000;

let db: Db;

beforeEach(() => {
  db = openTestDb();
});

afterEach(() => {
  db.$client.close();
});

describe("POST /auth/login", () => {
  it("sets the session cookie with its security attributes", async () => {
    const app = createApp({ db });
    await loginAsNewAdmin(app, db);
    const res = await request(app).post("/auth/login").send(ADMIN);
    expect(res.status).toBe(200);
    const cookies = res.get("Set-Cookie") ?? [];
    expect(cookies).toHaveLength(1);
    const attributes = cookies[0]!.split("; ");
    expect(attributes[0]).toMatch(/^session=[\w-]{43}$/);
    expect(attributes).toEqual(
      expect.arrayContaining([
        "HttpOnly",
        "Secure",
        "SameSite=Strict",
        "Path=/",
        "Max-Age=604800",
      ]),
    );
  });

  it("accepts the username in any letter case", async () => {
    const app = createApp({ db });
    await loginAsNewAdmin(app, db);
    const res = await request(app)
      .post("/auth/login")
      .send({ ...ADMIN, username: "ANNA" });
    expect(res.status).toBe(200);
    expect(res.body.username).toBe("anna");
  });

  it("creates a new session and keeps older ones valid", async () => {
    const app = createApp({ db });
    const first = await loginAsNewAdmin(app, db);
    const second = await login(app);
    expect(second).not.toBe(first);
    for (const cookie of [first, second]) {
      const res = await request(app).get("/auth/me").set("Cookie", cookie);
      expect(res.status).toBe(200);
    }
  });

  it.each([
    ["an unknown username", { ...ADMIN, username: "boris" }],
    ["a wrong password", { ...ADMIN, password: "wrong horse battery" }],
  ])("answers 401 for %s", async (_name, credentials) => {
    const app = createApp({ db });
    await loginAsNewAdmin(app, db);
    const res = await request(app).post("/auth/login").send(credentials);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Invalid credentials" });
    expect(res.get("Set-Cookie")).toBeUndefined();
  });

  it.each([
    ["no password", '{"username":"anna"}'],
    ["a password that is not a string", '{"username":"anna","password":1}'],
    ["an array", "[]"],
    ["malformed JSON", '{"username":'],
    ["an empty body", ""],
  ])("answers 400 for %s", async (_name, body) => {
    const res = await request(createApp({ db }))
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid input" });
  });

  it.each([
    ["an oversized body", {}, JSON.stringify({ username: "a".repeat(200_000) })],
    [
      "an unsupported charset",
      { "Content-Type": "application/json; charset=latin1" },
      "{}",
    ],
    ["an unknown encoding", { "Content-Encoding": "nope" }, "{}"],
    ["a corrupt gzip body", { "Content-Encoding": "gzip" }, "{}"],
  ])("answers 400 for %s", async (_name, headers, body) => {
    const res = await request(createApp({ db }))
      .post("/auth/login")
      .set({ "Content-Type": "application/json", ...headers })
      .send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid input" });
  });

  it("answers 400 for a body that is not JSON", async () => {
    const app = createApp({ db });
    await loginAsNewAdmin(app, db);
    const res = await request(app).post("/auth/login").type("form").send(ADMIN);
    expect(res.status).toBe(400);
  });
});

describe("GET /auth/me", () => {
  it("returns the current Account", async () => {
    const app = createApp({ db });
    const cookie = await loginAsNewAdmin(app, db);
    const res = await request(app)
      .get("/auth/me")
      .set("Cookie", `theme=dark; ${cookie}; lang=en`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number),
      username: "anna",
      role: "admin",
    });
  });
});

describe("POST /auth/logout", () => {
  it("ends only the current session and clears the cookie", async () => {
    const app = createApp({ db });
    const current = await loginAsNewAdmin(app, db);
    const other = await login(app);

    const res = await request(app).post("/auth/logout").set("Cookie", current);
    expect(res.status).toBe(204);
    expect(res.get("Set-Cookie")?.[0]).toMatch(
      /^session=; Path=\/; Expires=Thu, 01 Jan 1970/,
    );

    const after = await request(app).get("/auth/me").set("Cookie", current);
    expect(after.status).toBe(401);
    const otherAfter = await request(app).get("/auth/me").set("Cookie", other);
    expect(otherAfter.status).toBe(200);
  });
});

describe("POST /auth/logout with a malformed body", () => {
  it("still ends the session", async () => {
    const app = createApp({ db });
    const cookie = await loginAsNewAdmin(app, db);
    const res = await request(app)
      .post("/auth/logout")
      .set({ Cookie: cookie, "Content-Type": "application/json" })
      .send("{");
    expect(res.status).toBe(204);
    const after = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(after.status).toBe(401);
  });
});

describe("session expiry", () => {
  it("ends a session 7 days after login, even if it was used in between", async () => {
    const loginTime = Date.parse("2026-01-01T00:00:00Z");
    let time = loginTime;
    const app = createApp({ db, now: () => new Date(time) });
    const cookie = await loginAsNewAdmin(app, db);
    const me = () => request(app).get("/auth/me").set("Cookie", cookie);

    time = loginTime + 6 * DAY_MS;
    expect((await me()).status).toBe(200);
    time = loginTime + 7 * DAY_MS - 1;
    expect((await me()).status).toBe(200);
    time = loginTime + 7 * DAY_MS;
    const expired = await me();
    expect(expired.status).toBe(401);
    expect(expired.body).toEqual({ error: "Unauthorized" });

    // Still rejected when the clock goes back: the session was deleted.
    time = loginTime;
    expect((await me()).status).toBe(401);
  });
});

describe("requests without a valid session", () => {
  it.each([
    ["get", "/auth/me"],
    ["post", "/auth/logout"],
    ["get", "/auth/login"],
    ["post", "/health"],
    ["get", "/no-such-route"],
  ] as const)("answers 401 for %s %s", async (method, path) => {
    const res = await request(createApp({ db }))[method](path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it.each(["session=", "session=unknown-token", "session=%zz", "session"])(
    "answers 401 for the cookie %j",
    async (cookie) => {
      const res = await request(createApp({ db }))
        .get("/auth/me")
        .set("Cookie", cookie);
      expect(res.status).toBe(401);
    },
  );

  it("answers 401 before it reads the body", async () => {
    const res = await request(createApp({ db }))
      .post("/no-such-route")
      .set("Content-Type", "application/json")
      .send("{");
    expect(res.status).toBe(401);
  });
});
