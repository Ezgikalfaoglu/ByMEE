import { Redirect } from 'expo-router';

/** Open the Melike welcome and onboarding flow on first launch. */
export default function Index() {
  return <Redirect href="/onboarding" />;
}
