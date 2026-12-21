/**
 * The little helper Beemys (22 Dec): Beemy's own face in one colour per part of your life. They show
 * on the cards of what Beemy did, so you see at a glance which helper did it.
 */
export type MiniColor = 'blue' | 'green' | 'coral' | 'pink' | 'violet';
export const MINI: Record<MiniColor, { src: number; bg: string; ink: string; main: string }> = {
  blue: { src: require('../assets/mini-beemy-blue.png'), bg: '#E3F0FB', ink: '#1F5F93', main: '#2E7FC0' },
  green: { src: require('../assets/mini-beemy-green.png'), bg: '#E1F4EA', ink: '#136B3F', main: '#17834D' },
  coral: { src: require('../assets/mini-beemy-coral.png'), bg: '#FCE9E3', ink: '#A63F27', main: '#D2553A' },
  pink: { src: require('../assets/mini-beemy-pink.png'), bg: '#F8E4F3', ink: '#8A2F76', main: '#B8419B' },
  violet: { src: require('../assets/mini-beemy-violet.png'), bg: '#ECE8FF', ink: '#3E2FA0', main: '#6A4BF0' },
};
