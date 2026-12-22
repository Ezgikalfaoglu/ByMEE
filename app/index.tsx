import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { isDemo } from '@/edition';
import { restoreLiveMode } from '@/features/start-profile/lib/liveMode';
import { currentLiveSession } from '@/model';
import { isSetupCompleted, isSignedOut } from '@/storage/settings';

/**
 * BM-006: first-start check.
 * Demo (branch ezgi): first start opens 01 Welcome (/onboarding); after setup the app always opens 09 Home.
 * Working app (main, 22 Dec): it opens the sign-in (/start) until there is a live session, then Home.
 * Onboarding calls markSetupCompleted() from '@/storage/settings' when it finishes.
 */
export default function Index() {
  const [to, setTo] = useState<'/home' | '/onboarding' | '/start' | null>(null);

  useEffect(() => {
    let active = true;
    if (!isDemo) {
      void restoreLiveMode().then(() => { if (active) setTo(currentLiveSession() ? '/home' : '/start'); }, () => { if (active) setTo('/start'); });
    } else {
      Promise.all([isSetupCompleted(), isSignedOut()]).then(([done, signedOut]) => {
        if (active) setTo(done && !signedOut ? '/home' : '/onboarding');
      });
    }
    return () => {
      active = false;
    };
  }, []);

  if (to === null) return null;
  return <Redirect href={to} />;
}
