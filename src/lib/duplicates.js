/**
 * Duplicate detection for imported questions.
 *
 * Two questions are "the same" when their text matches once spacing,
 * punctuation and case are removed — that catches the same question
 * exported twice, or the same paper uploaded as two files.
 */

const STRIP = /[^a-z0-9\u0370-\u03ff\u0400-\u04ff\u0900-\u097f]+/g;

export function normaliseQuestionKey(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(STRIP, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fallbackHash(value) {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return `h${hash.toString(16).padStart(8, '0')}${value.length.toString(16)}`;
}

/** Short stable hash of the normalised question text. */
export async function hashQuestionText(text) {
  const key = normaliseQuestionKey(text);
  if (!key) return null;
  if (globalThis.crypto?.subtle) {
    try {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
      return [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 24);
    } catch {
      /* fall through to the non-crypto hash */
    }
  }
  return fallbackHash(key);
}

/** Annotate candidates with a duplicate flag against hashes already in the bank. */
export async function markDuplicates(candidates, existingHashes) {
  const seen = new Set(existingHashes || []);
  const out = [];
  for (const question of candidates) {
    const hash = await hashQuestionText(question.question_text);
    const duplicate = Boolean(hash && seen.has(hash));
    if (hash) seen.add(hash); // duplicates inside the same batch are caught too
    // Duplicates arrive unticked so a re-import cannot silently double the bank.
    out.push({
      ...question,
      content_hash: hash,
      duplicate,
      include: duplicate ? false : question.include !== false,
    });
  }
  return out;
}
