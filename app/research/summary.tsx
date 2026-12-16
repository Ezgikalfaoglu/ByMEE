import { Stack } from 'expo-router';
import EvaluationSummaryScreen from '@/features/start-profile/screens/EvaluationSummaryScreen';

export default function EvaluationSummaryRoute() {
  return <><Stack.Screen options={{ headerShown: false }} /><EvaluationSummaryScreen /></>;
}
