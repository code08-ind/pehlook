import { notFound } from 'next/navigation';
import { Gallery } from '../../../src/design/Gallery';

/** Every shared part in every state, for comparing with the design. Development only. */
export default function DesignPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Gallery />;
}
