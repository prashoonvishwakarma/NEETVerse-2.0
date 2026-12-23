import { ASSERTION_OPTIONS } from '../../lib/constants';
import { Badge, DifficultyBadge } from '../ui';

export default function QuestionPreview({ question, showAnswer = true, index }) {
  if (!question) return null;
  const isNumerical = question.question_type === 'numerical';
  const options = question.question_type === 'assertion_reason' ? ASSERTION_OPTIONS : question.options || [];

  return (
    <div className="review-item">
      <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
        {index !== undefined ? (
          <span className="q-number">Q{index + 1}</span>
        ) : null}
        <Badge tone="brand">{question.subject}</Badge>
        <Badge tone="neutral">{question.chapter}</Badge>
        <DifficultyBadge level={question.difficulty} />
        <Badge tone="info">
          {question.question_type === 'mcq'
            ? 'MCQ'
            : question.question_type === 'multiple_select'
            ? 'Multiple Select'
            : question.question_type === 'assertion_reason'
            ? 'Assertion & Reason'
            : 'Numerical'}
        </Badge>
        <span className="grow" />
        <span className="hint mono">
          +{question.marks} / −{Math.abs(question.negative_marks || 0)}
        </span>
      </div>

      <div className="q-text" style={{ fontSize: 14.5 }}>
        {question.question_text}
      </div>

      {question.image_url ? (
        <img src={question.image_url} alt="Question attachment" className="q-image" style={{ maxHeight: 240 }} />
      ) : null}

      {isNumerical ? (
        <div className="row wrap" style={{ marginTop: 16, gap: 16 }}>
          <Badge tone="success">Answer: {question.correct_value}</Badge>
          {Number(question.tolerance) > 0 ? (
            <Badge tone="neutral">Tolerance ±{question.tolerance}</Badge>
          ) : null}
        </div>
      ) : (
        <div className="stack-sm" style={{ marginTop: 14 }}>
          {options.map((option) => {
            const correct =
              showAnswer &&
              (question.question_type === 'multiple_select'
                ? (question.correct_options || []).includes(option.id)
                : option.id === question.correct_option);
            return (
              <div key={option.id} className={`opt ${correct ? 'correct' : ''}`}>
                <b style={{ width: 16, flex: '0 0 auto' }}>{option.id}</b>
                <span className="wrap-anywhere">{option.text}</span>
              </div>
            );
          })}
        </div>
      )}

      {question.explanation ? (
        <div
          style={{
            marginTop: 14,
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--surface-2)',
            fontSize: 13,
            lineHeight: 1.7,
            color: 'var(--text-2)',
          }}
        >
          <b style={{ color: 'var(--text)' }}>Explanation: </b>
          {question.explanation}
        </div>
      ) : null}
    </div>
  );
}
