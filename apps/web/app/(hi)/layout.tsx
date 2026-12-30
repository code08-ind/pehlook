import type { ReactNode } from 'react';
import { Document, pageMetadata } from '../../src/Document';

export const metadata = pageMetadata('hi');

export default function Layout({ children }: { children: ReactNode }) {
  return <Document locale="hi">{children}</Document>;
}
