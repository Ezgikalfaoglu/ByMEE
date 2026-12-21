import { isDemo } from '@/edition';
import { useEffect, useState } from 'react';
import { getStoredProfile, type StoredProfile } from '@/storage/settings';

/** The example user of the sample data (Figma frames), used until someone signs up on this device. */
// The demo's sample user (branch ezgi). The working app (main) shows only who really signed in.
export const SAMPLE_PROFILE: StoredProfile = isDemo ? { name: 'Elif Yılmaz', email: 'elif.y@mail.com' } : { name: '', email: '' };

/** 09 Home greeting by the time of day: morning 05–12, afternoon 12–18, evening after that. */
export function greeting(hour: number, tr: boolean): string {
  if (hour >= 5 && hour < 12) return tr ? 'Günaydın' : 'Good morning';
  if (hour >= 12 && hour < 18) return tr ? 'İyi günler' : 'Good afternoon';
  return tr ? 'İyi akşamlar' : 'Good evening';
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || SAMPLE_PROFILE.name.split(' ')[0];

/** The signed-up user's name and email from the device, or the sample user. */
export function useProfile(): StoredProfile {
  const [profile, setProfile] = useState<StoredProfile>(SAMPLE_PROFILE);
  useEffect(() => {
    let live = true;
    void getStoredProfile().then((saved) => { if (live && saved?.name) setProfile(saved); });
    return () => { live = false; };
  }, []);
  return profile;
}
