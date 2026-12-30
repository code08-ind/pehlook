import { notFound } from 'next/navigation';
import { Dashboard } from '../../../../src/design/Dashboard';

/** R4 rebuilt with its own words, to compare with the picture. Development only. */
export default function DashboardReference() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Dashboard />;
}
