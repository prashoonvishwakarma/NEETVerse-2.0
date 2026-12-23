import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, position: 'relative', zIndex: 1 }}>
      <div className="card pad" style={{ maxWidth: 440, textAlign: 'center' }}>
        <div className="empty">
          <div className="empty-icon">
            <Compass size={24} />
          </div>
          <h3>Page not found</h3>
          <p>That link does not exist in NEETVerse. It may have been moved or deleted.</p>
          <Link className="btn btn-primary btn-sm" to="/">
            Back to your dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
