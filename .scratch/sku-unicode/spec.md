# SKU in one Unicode form

Status: ready-for-agent

Terms are defined in `GLOSSARY.md`.

## Problem

Unicode can write some letters in two ways. "Й" is either one character (U+0419) or "И" with a combining breve (U+0418 U+0306). "Ї" has the same problem. The two forms look the same on the screen, but the API compares them as different text. So two Products can have SKUs that look the same, although no two Products may have the same SKU. macOS file names and some PDF files are common sources of the second form.

## Solution

The API converts every SKU to the Unicode form NFC before it checks and stores it. Both ways to write a letter then give the same SKU.

## Rules

- A SKU is trimmed, converted to upper case and then to NFC. The length of 1 to 64 characters is checked after that.
- This applies to `POST /products` and `PATCH /products/:id`.
- The answers and the error `409 {"error":"SKU taken"}` do not change.

## Implementation decisions

- Use `String.prototype.normalize("NFC")`. No new dependencies and no schema change.
- No data migration: on 2026-12-26 the shop's database had no Products. If it has Products when this ticket starts, first check that their SKUs are in NFC, and ask if any is not.

## Testing decisions

Tests go through HTTP with supertest and an in-memory database, like the existing ones. Write the two forms as `\u` escapes, so that an editor cannot change them.

## Out of scope

- Letters of different alphabets that look alike, such as the Latin "A" and the Cyrillic "А"
- NFKC, which would also change characters such as "№" and "²"
- `name` and `note`
