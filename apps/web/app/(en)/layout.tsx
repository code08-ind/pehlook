import type { ReactNode } from 'react';
import { Document, pageMetadata } from '../../src/Document';

export const metadata = pageMetadata('en');

export default function Layout({ children }: { children: ReactNode }) {
  return <Document locale="en">{children}</Document>;
}
