import { ASSERTION_OPTIONS } from './constants.js';

/**
 * Turns the plain text of a question paper into candidate questions.
 *
 * Everything here is heuristic on purpose: coaching PDFs are laid out in
 * dozens of ways and OCR adds its own noise. The module never writes to the
 * database from the parser — the review screen edits and approves first.
 */

const LIGATURES = [
  [/ﬁ/g, 'fi'],
  [/ﬂ/g, 'fl'],
  [/ﬀ/g, 'ff'],
  [/ﬃ/g, 'ffi'],
  [/ﬄ/g, 'ffl'],
  [/\u00a0/g, ' '],
  [/[\u2018\u2019]/g, "'"],
  [/[\u201c\u201d]/g, '"'],
  [/[\u2010-\u2015]/g, '-'],
  [/\u2212/g, '-'],
];

/** ASCII and OCR spellings of the symbols a NEET paper relies on. */
const SYMBOLS = [
  [/\s*->\s*/g, ' → '],
  [/\s*<->\s*/g, ' ↔ '],
  [/\s*=>\s*/g, ' ⇒ '],
  [/\s*<=\s*/g, ' ≤ '],
  [/\s*>=\s*/g, ' ≥ '],
  [/\s*!=\s*/g, ' ≠ '],
  [/\s*\+-\s*/g, ' ± '],
  [/\bsqrt\s*\(/gi, '√('],
  [/\bsqrt\s*(\d)/gi, '√$1'],
  [/\bdegrees?\b/gi, '°'],
  [/\bdeg\b/gi, '°'],
  [/\bmi-?cro\b/gi, 'µ'],
  [/\bomega\b/gi, 'Ω'],
  [/\blambda\b/gi, 'λ'],
  [/\btheta\b/gi, 'θ'],
  [/\bpi\b/gi, 'π'],
  [/\balpha\b/gi, 'α'],
  [/\bbeta\b/gi, 'β'],
  [/\bgamma\b/gi, 'γ'],
  [/\bdelta\b/gi, 'Δ'],
  [/\binfinity\b/gi, '∞'],
  [/\bx\s*10\s*\^\s*(-?\d+)/gi, '×10^$1'],
  [/\b(\d)\s*(?:x|X)\s*10\s*\^\s*(-?\d+)/g, '$1×10^$2'],
];

export function normaliseSymbols(text) {
  let out = String(text || '');
  SYMBOLS.forEach(([pattern, replacement]) => {
    out = out.replace(pattern, replacement);
  });
  return out;
}

export function normalise(text) {
  let out = String(text || '').replace(/\r\n?/g, '\n');
  LIGATURES.forEach(([pattern, replacement]) => {
    out = out.replace(pattern, replacement);
  });
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n');
}

const OPTION_LETTER = /(?:^|[\s;:,.])(?:\(([A-Da-d])\)|\b([A-Da-d])[.)])\s+/g;
const OPTION_NUMBER = /(?:^|\s)\(([1-4])\)\s+/g;
const ANSWER_MARKER =
  /\b(?:Ans(?:wer)?|Correct\s*(?:Answer|Option|Choice)s?|Key)\s*[.:\-\u2013]?\s*/i;
const ANSWER_VALUE = /^\s*\(?\s*(-?\d+(?:\.\d+)?)\s*\)?/;
const SOLUTION = /\b(?:Sol(?:ution)?|Explanation)\s*[.:\-\u2013]?\s*/i;

/** Join extracted lines, keeping equations on their own line. */
function collapse(text) {
  const lines = String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return lines
    .reduce((acc, line) => {
      if (!acc) return line;
      const isEquation = /[=≈≠≤≥→↔±√∑∫]/.test(line) && line.length < 90;
      return `${acc}${isEquation ? '\n' : ' '}${line}`;
    }, '')
    .replace(/ {2,}/g, ' ')
    .trim();
}

function longestRun(letters, expected) {
  let best = [];
  for (let start = 0; start < letters.length; start += 1) {
    if (letters[start] !== expected[0]) continue;
    const run = [expected[0]];
    let cursor = start + 1;
    for (let step = 1; step < expected.length; step += 1) {
      while (cursor < letters.length && letters[cursor] !== expected[step]) cursor += 1;
      if (cursor >= letters.length) break;
      run.push(expected[step]);
      cursor += 1;
    }
    if (run.length > best.length) best = run;
    if (best.length === expected.length) return best;
  }
  return best;
}

/** Find a run of option markers (A,B,C,D or 1,2,3,4) inside a block. */
function findOptionMarkers(block) {
  const letters = [];
  const letterRegex = new RegExp(OPTION_LETTER.source, 'g');
  let match;
  while ((match = letterRegex.exec(block))) {
    const letter = (match[1] || match[2]).toUpperCase();
    letters.push({ letter, start: match.index, end: letterRegex.lastIndex });
  }

  const sequence = longestRun(letters.map((item) => item.letter), ['A', 'B', 'C', 'D']);
  if (sequence.length >= 2) {
    const run = [];
    let index = 0;
    for (const item of letters) {
      if (index < sequence.length && item.letter === sequence[index]) {
        run.push(item);
        index += 1;
      }
      if (index === sequence.length) break;
    }
    return { markers: run, numbering: 'letter' };
  }

  const numbers = [];
  const numberRegex = new RegExp(OPTION_NUMBER.source, 'g');
  while ((match = numberRegex.exec(block))) {
    numbers.push({ letter: match[1], start: match.index, end: numberRegex.lastIndex });
  }
  const numberSequence = longestRun(numbers.map((item) => item.letter), ['1', '2', '3', '4']);
  if (numberSequence.length >= 2) {
    const run = [];
    let index = 0;
    for (const item of numbers) {
      if (index < numberSequence.length && item.letter === numberSequence[index]) {
        run.push(item);
        index += 1;
      }
      if (index === numberSequence.length) break;
    }
    return { markers: run, numbering: 'number' };
  }

  return { markers: [], numbering: 'none' };
}

function splitAnswer(block) {
  const match = block.match(ANSWER_MARKER);
  if (!match) return { body: block, tail: '' };
  return { body: block.slice(0, match.index), tail: block.slice(match.index) };
}

/** Read every option letter/digit that follows the answer marker. */
function readAnswerKeys(after, numbering) {
  const segment = String(after || '').split(/[.;\n]/)[0].slice(0, 40);
  const keys = [];
  const pattern = /\(([A-Da-d1-4])\)|\b([A-Da-d1-4])\b/g;
  let match;
  while ((match = pattern.exec(segment))) {
    const token = (match[1] || match[2] || '').toUpperCase();
    if (!token) continue;
    if (/^[1-4]$/.test(token) && numbering !== 'number') continue;
    if (/^[A-D]$/.test(token) && numbering === 'number') continue;
    const normalised = /^[1-4]$/.test(token)
      ? { '1': 'A', '2': 'B', '3': 'C', '4': 'D' }[token]
      : token;
    if (!keys.includes(normalised)) keys.push(normalised);
    if (keys.length === 4) break;
  }
  return keys;
}

function parseBlock(rawBlock, meta) {
  const warnings = [];
  const { body, tail } = splitAnswer(rawBlock);

  const marker = rawBlock.match(ANSWER_MARKER);
  const afterMarker = marker ? rawBlock.slice(marker.index + marker[0].length) : '';

  const { markers, numbering } = findOptionMarkers(body);
  const answerKeys = afterMarker ? readAnswerKeys(afterMarker, numbering) : [];

  let correctOption = answerKeys.length === 1 ? answerKeys[0] : null;
  let correctOptions = answerKeys.length > 1 ? answerKeys : [];

  // afterMarker already sits just past "Ans." — read the value at its start.
  const numericMatch = afterMarker ? afterMarker.match(ANSWER_VALUE) : null;
  const numericAnswer = numericMatch ? Number(numericMatch[1]) : null;

  const solutionMatch = rawBlock.match(SOLUTION);
  const explanation = solutionMatch
    ? collapse(rawBlock.slice(solutionMatch.index + solutionMatch[0].length)).slice(0, 600)
    : '';

  let stem = body;
  const options = [];
  if (markers.length >= 2) {
    stem = body.slice(0, markers[0].start);
    markers.forEach((item, index) => {
      const from = item.end;
      const to = index + 1 < markers.length ? markers[index + 1].start : body.length;
      const text = collapse(body.slice(from, to)).replace(/[;,]\s*$/, '');
      if (text) {
        options.push({ id: ['A', 'B', 'C', 'D'][index], text: normaliseSymbols(text) });
      }
    });
    if (options.length < 4) warnings.push(`Only ${options.length} options detected`);
  }

  let questionText = collapse(stem)
    .replace(/^\s*(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[.)]\s*/i, '')
    .trim();
  questionText = normaliseSymbols(questionText);

  const isAssertionReason = /assertion/i.test(questionText) && /reason/i.test(questionText);
  if (isAssertionReason) {
    questionText = questionText.replace(/\s*(Reason\s*\(R\)\s*:)/i, '\n$1');
  }

  let questionType = 'mcq';
  let finalOptions = options;
  let correctValue = null;
  let tolerance = null;

  if (isAssertionReason) {
    questionType = 'assertion_reason';
    finalOptions = ASSERTION_OPTIONS.map((option) => ({ ...option }));
    correctOptions = [];
    if (!correctOption) warnings.push('Answer not detected');
  } else if (options.length === 0) {
    if (numericAnswer !== null) {
      questionType = 'numerical';
      correctValue = numericAnswer;
      tolerance = 0;
      correctOption = null;
      correctOptions = [];
    } else {
      warnings.push('No options detected — fill them in');
    }
  } else if (correctOptions.length > 1) {
    questionType = 'multiple_select';
    warnings.push('Multiple correct answers detected');
  } else if (!correctOption) {
    warnings.push('Answer not detected');
  }

  if (questionText.length < 10) warnings.push('Question text looks incomplete');

  return {
    id: `draft_${meta.index}_${Math.random().toString(36).slice(2, 7)}`,
    question_text: questionText,
    question_type: questionType,
    options: finalOptions,
    correct_option: questionType === 'numerical' || questionType === 'multiple_select' ? null : correctOption,
    correct_options: questionType === 'multiple_select' ? correctOptions : [],
    correct_value: correctValue,
    tolerance,
    explanation: normaliseSymbols(explanation),
    subject: meta.subject,
    chapter: meta.chapter,
    topic: meta.topic,
    difficulty: meta.difficulty,
    marks: meta.marks,
    negative_marks: meta.negative_marks,
    image_url: '',
    status: 'draft',
    source_page: meta.page,
    warnings,
    include: questionText.length >= 10,
  };
}

/**
 * @param {string} text normalised text of the whole PDF
 * @param {{subject?:string,chapter?:string,difficulty?:string,marks?:number,negative_marks?:number}} defaults
 */
export function parseQuestions(text, defaults = {}) {
  const meta = {
    subject: defaults.subject || 'Physics',
    chapter: defaults.chapter || 'Units and Measurements',
    topic: defaults.topic || null,
    difficulty: defaults.difficulty || 'medium',
    marks: Number(defaults.marks) || 4,
    negative_marks: Math.abs(Number(defaults.negative_marks) || 1),
  };

  const lines = normalise(text).split('\n');
  const blocks = [];
  let current = null;
  let lastNumber = 0;

  lines.forEach((line) => {
    const startMatch = line.match(/^\s*(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[.)]\s*/);
    if (startMatch) {
      const number = Number(startMatch[1]);
      const plausible =
        number === lastNumber + 1 || (lastNumber === 0 && number <= 5) || number === lastNumber;
      if (plausible && line.replace(startMatch[0], '').trim().length > 0) {
        if (current) blocks.push(current);
        current = { number, lines: [line.replace(startMatch[0], '').trim()] };
        lastNumber = number;
        return;
      }
    }
    if (current) {
      if (/^\d{1,3}$/.test(line.trim())) return; // stray page number
      current.lines.push(line);
    }
  });
  if (current) blocks.push(current);

  return blocks
    .map((block, index) => ({
      ...parseBlock(block.lines.join('\n'), { ...meta, index }),
      number: block.number,
    }))
    .filter((question) => question.question_text.length > 0);
}

const hasAnswer = (question) =>
  question.question_type === 'numerical'
    ? question.correct_value !== null && question.correct_value !== undefined
    : question.question_type === 'multiple_select'
    ? (question.correct_options || []).length > 1
    : Boolean(question.correct_option);

/** Small helper used by the UI to show how good the extraction looks. */
export function summariseQuestions(questions) {
  const total = questions.length;
  const withAnswer = questions.filter(hasAnswer).length;
  const withOptions = questions.filter((question) =>
    question.question_type === 'numerical' ? true : question.options.length >= 2
  ).length;
  return { total, withAnswer, withOptions };
}

export const __internals = { findOptionMarkers, parseBlock, readAnswerKeys };
