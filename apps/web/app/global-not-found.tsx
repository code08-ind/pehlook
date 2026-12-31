import { Document, pageMetadata } from '../src/Document';
import { NotFound } from '../src/NotFound';

export const metadata = pageMetadata('en');

/** Every unknown address. It stands alone, because the two languages have separate layouts. */
export default function GlobalNotFound() {
  return (
    <Document locale="en">
      <NotFound />
    </Document>
  );
}
