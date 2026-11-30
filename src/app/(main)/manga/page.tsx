import { Suspense } from 'react';
import MangaBrowse from '@/components/pages/MangaBrowse';

export default function MangaPage() {
  return (
    <Suspense fallback={<div className="py-10 text-[#F5F5F2]/60">Loading manga...</div>}>
      <MangaBrowse />
    </Suspense>
  );
}
