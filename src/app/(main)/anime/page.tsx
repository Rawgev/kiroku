import { Suspense } from 'react';
import AnimeBrowse from '@/components/pages/AnimeBrowse';

export default function AnimePage() {
  return (
    <Suspense fallback={<div className="py-10 text-[#F5F5F2]/60">Loading anime...</div>}>
      <AnimeBrowse />
    </Suspense>
  );
}
