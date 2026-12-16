import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { isSetupCompleted, isSignedOut } from '@/storage/settings';

/**
 * BM-006: first-start check.
 * First start opens 01 Welcome (/onboarding); after setup the app always opens 09 Home (/home).
 * Onboarding calls markSetupCompleted() from '@/storage/settings' when it finishes.
 */
export default function Index() {
  const [setupCompleted, setSetupCompleted] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([isSetupCompleted(), isSignedOut()]).then(([done, signedOut]) => {
      if (active) setSetupCompleted(done && !signedOut);
    });
    return () => {
      active = false;
    };
  }, []);

  if (setupCompleted === null) return null;
  return <Redirect href={setupCompleted ? '/home' : '/onboarding'} />;
}
