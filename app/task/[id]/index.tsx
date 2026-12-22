import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * 22 · Live plan, retired from the app on 22 Dec (Ezgi, Hakan Hoca: no step-by-step plan and no
 * "pick one, I ask first"). Every task opens its done screen: what Beemy did, Edit and Undo.
 * LivePlanScreen stays in the code base (and its tests) for the report; no route shows it.
 */
export default function TaskRoute() {
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/task/${id}/done`} />;
}
