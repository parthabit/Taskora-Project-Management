import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <div className="card" style={{ marginTop: 40 }}>
      <EmptyState icon={Compass} title="We can’t find that page" action={<Link className="btn btn-primary" to="/">Back to dashboard</Link>}>
        The link may be broken, or the page may have moved.
      </EmptyState>
    </div>
  );
}
