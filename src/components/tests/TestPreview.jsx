import { useState } from 'react';
import { CalendarClock, Clock, FileText, ListChecks, Target } from 'lucide-react';
import { durationLabel, formatDate } from '../../lib/utils';
import { Badge, Tabs } from '../ui';
import QuestionPreview from '../questions/QuestionPreview';

export default function TestPreview({ test, questions = [] }) {
  const [showAnswers, setShowAnswers] = useState(false);
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks || 0), 0);

  return (
    <div className="stack">
      <div className="card pad" style={{ background: 'var(--surface-2)' }}>
        <h2 style={{ fontSize: 19, marginBottom: 8 }}>{test?.title || 'Untitled test'}</h2>
        {test?.description ? (
          <p className="hint" style={{ marginBottom: 14 }}>
            {test.description}
          </p>
        ) : null}
        <div className="row wrap" style={{ gap: 18, fontSize: 12.5, color: 'var(--muted)' }}>
          <span className="row" style={{ gap: 6 }}>
            <ListChecks size={14} /> {questions.length} questions
          </span>
          <span className="row" style={{ gap: 6 }}>
            <Target size={14} /> {totalMarks} marks
          </span>
          <span className="row" style={{ gap: 6 }}>
            <Clock size={14} /> {durationLabel(test?.duration_minutes || 0)}
          </span>
          {test?.scheduled_at ? (
            <span className="row" style={{ gap: 6 }}>
              <CalendarClock size={14} /> {formatDate(test.scheduled_at, true)}
            </span>
          ) : null}
        </div>
      </div>

      {test?.instructions ? (
        <div className="card pad">
          <div className="row" style={{ gap: 8, marginBottom: 8 }}>
            <FileText size={15} />
            <b style={{ fontSize: 13.5 }}>Instructions</b>
          </div>
          <p className="hint" style={{ whiteSpace: 'pre-wrap' }}>
            {test.instructions}
          </p>
        </div>
      ) : null}

      <div className="row between">
        <Badge tone="neutral">{questions.length} questions in this paper</Badge>
        <Tabs
          tabs={[
            { value: 'paper', label: 'Question paper' },
            { value: 'key', label: 'Answer key' },
          ]}
          value={showAnswers ? 'key' : 'paper'}
          onChange={(value) => setShowAnswers(value === 'key')}
        />
      </div>

      {questions.length === 0 ? (
        <p className="hint">No questions selected yet — add a few from the question bank.</p>
      ) : (
        <div>
          {questions.map((question, index) => (
            <QuestionPreview
              key={question.id}
              question={question}
              index={index}
              showAnswer={showAnswers}
            />
          ))}
        </div>
      )}
    </div>
  );
}
