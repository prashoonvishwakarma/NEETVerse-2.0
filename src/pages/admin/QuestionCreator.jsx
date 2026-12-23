import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { db } from '../../data/db';
import { useToast } from '../../context/ToastContext';
import QuestionForm from '../../components/questions/QuestionForm';
import { Badge, LoadingBlock } from '../../components/ui';

export default function QuestionCreator() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [question, setQuestion] = useState(null);
  const [loading, setLoading] = useState(Boolean(id));

  useEffect(() => {
    if (!id) {
      setQuestion(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    db.questions
      .get(id)
      .then((row) => {
        if (!alive) return;
        if (!row) {
          toast.error('That question no longer exists.');
          navigate('/admin/questions', { replace: true });
          return;
        }
        setQuestion(row);
      })
      .catch((error) => toast.error(error.message || 'Could not load the question.'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id, navigate, toast]);

  const imageFromUpload = searchParams.get('image');
  const initial = question
    ? question
    : imageFromUpload
    ? {
        question_text: '',
        question_type: 'mcq',
        subject: 'Physics',
        chapter: 'Units and Measurements',
        topic: '',
        difficulty: 'medium',
        options: [
          { id: 'A', text: '' },
          { id: 'B', text: '' },
          { id: 'C', text: '' },
          { id: 'D', text: '' },
        ],
        correct_option: 'A',
        marks: 4,
        negative_marks: 1,
        explanation: '',
        image_url: imageFromUpload,
        status: 'draft',
      }
    : null;

  const handleSubmit = async (payload) => {
    try {
      const saved = await db.questions.save({ ...payload, ...(question ? { id: question.id } : {}) });
      toast.success(
        payload.status === 'published'
          ? 'Question published to the bank.'
          : 'Draft saved. You can publish it from the question bank.'
      );
      navigate('/admin/questions', { state: { highlight: saved.id } });
    } catch (error) {
      toast.error(error.message || 'Could not save the question.');
      throw error;
    }
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="row" style={{ gap: 10 }}>
            <Link className="btn btn-ghost btn-icon btn-sm" to="/admin/questions" aria-label="Back to question bank">
              <ArrowLeft size={16} />
            </Link>
            <h1 style={{ fontSize: 24 }}>{question ? 'Edit question' : 'Create a question'}</h1>
            {question ? <Badge tone={question.status === 'published' ? 'success' : 'warn'}>{question.status}</Badge> : null}
          </div>
          <p className="hint" style={{ marginTop: 6 }}>
            Marking, classification and the correct answer are required before publishing.
          </p>
        </div>
        <Badge tone="neutral">
          <Info size={12} /> Saved questions appear in the Question Bank
        </Badge>
      </div>

      {loading ? (
        <LoadingBlock label="Loading question…" />
      ) : (
        <QuestionForm
          initial={initial}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/admin/questions')}
        />
      )}
    </div>
  );
}
