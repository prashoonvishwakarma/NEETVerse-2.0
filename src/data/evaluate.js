import { ASSERTION_OPTIONS } from '../lib/constants';

/**
 * Evaluation helper shared by the in-browser demo store.
 * In production this logic lives inside the `submit_attempt` Postgres
 * function so answers are never scored on the client.
 */
export function evaluateAttempt({ attempt, test, links, questions, answers }) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const answerByQuestion = new Map(answers.map((a) => [a.question_id, a]));

  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;
  let score = 0;
  let maxScore = 0;
  const subjects = {};

  links.forEach((link) => {
    const question = byId.get(link.question_id);
    if (!question) return;
    const marks = Number(link.marks ?? question.marks ?? 4);
    const penalty = Math.abs(Number(link.negative_marks ?? question.negative_marks ?? 1));
    const answer = answerByQuestion.get(question.id);

    maxScore += marks;
    const bucket = subjects[question.subject] || {
      subject: question.subject,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
      score: 0,
      max: 0,
    };
    bucket.max += marks;

    const answered =
      question.question_type === 'numerical'
        ? answer?.numerical_value !== null && answer?.numerical_value !== undefined && answer?.numerical_value !== ''
        : question.question_type === 'multiple_select'
        ? Array.isArray(answer?.selected_options) && answer.selected_options.length > 0
        : Boolean(answer?.selected_option);

    if (!answered) {
      unattempted += 1;
      bucket.unattempted += 1;
      subjects[question.subject] = bucket;
      return;
    }

    let isCorrect = false;
    if (question.question_type === 'numerical') {
      const tolerance = Number(question.tolerance ?? 0);
      isCorrect = Math.abs(Number(answer.numerical_value) - Number(question.correct_value)) <= tolerance;
    } else if (question.question_type === 'multiple_select') {
      const picked = [...(answer.selected_options || [])].map(String).sort();
      const expected = [...(question.correct_options || [])].map(String).sort();
      isCorrect = picked.length > 0 && picked.length === expected.length && picked.every((key, i) => key === expected[i]);
    } else {
      isCorrect = String(answer.selected_option) === String(question.correct_option);
    }

    if (isCorrect) {
      correct += 1;
      score += marks;
      bucket.correct += 1;
      bucket.score += marks;
    } else {
      incorrect += 1;
      score -= penalty;
      bucket.incorrect += 1;
      bucket.score -= penalty;
    }
    subjects[question.subject] = bucket;
  });

  const attempted = correct + incorrect;
  const subjectBreakdown = Object.values(subjects).map((s) => ({
    ...s,
    score: Math.round(s.score * 100) / 100,
    percentage: s.max ? Math.max(0, Math.round((s.score / s.max) * 1000) / 10) : 0,
  }));

  const roundedScore = Math.round(score * 100) / 100;

  return {
    attempt_id: attempt.id,
    test_id: test.id,
    student_id: attempt.student_id,
    correct_count: correct,
    incorrect_count: incorrect,
    unattempted_count: unattempted,
    total_questions: links.length,
    score: roundedScore,
    max_score: maxScore,
    percentage: maxScore ? Math.max(0, Math.round((roundedScore / maxScore) * 1000) / 10) : 0,
    accuracy: attempted ? Math.round((correct / attempted) * 1000) / 10 : 0,
    subject_breakdown: subjectBreakdown,
    time_taken_seconds: attempt.time_taken_seconds ?? 0,
    created_at: attempt.submitted_at || new Date().toISOString(),
  };
}

export function slugId(prefix, n) {
  return `${prefix}_${String(n).padStart(3, '0')}`;
}

export { ASSERTION_OPTIONS };
