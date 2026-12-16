import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { OffersAndNegotiationScreen } from '@/features/task-tools';

/** 28 · Offers and negotiation (BM-067, Eda). Figma frame: 28 · BM-067 · Offers and negotiation · Eda. Back → 22 Live plan. */
export default function OffersAndNegotiationRoute() {
  const router = useRouter();
  const { id = 'demo' } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <OffersAndNegotiationScreen
        taskId={id}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(`/task/${id}` as Href))}
        onRaiseLimit={(amount) => router.push(`/task/${id}/new-limit?suggested=${amount}` as Href)}
        onAccepted={(outcome) => {
          if (outcome.kind === 'approve')
            router.push(`/task/${id}/${outcome.screen}?actionId=${encodeURIComponent(outcome.actionId)}` as Href);
        }}
      />
    </>
  );
}
