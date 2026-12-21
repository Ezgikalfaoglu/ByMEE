/**
 * Which Beemy this build is (22 Dec, Ezgi: "mainde çalışan versiyon olacak, ezgide demo versiyon olacak").
 *
 * - demo: the sample world for the phone demo (Elif, the June holiday, what the helpers did overnight).
 *   Branch ezgi, and the web demo on GitHub Pages.
 * - live: the working app on main. No sample people, tasks or cards; only what you give Beemy, what you
 *   teach it and what your connected accounts hold.
 *
 * A build can choose with EXPO_PUBLIC_BEEMY_EDITION=demo|live. Tests always run the demo unless they set it.
 * This is main, the working app.
 * Merging ezgi into main keeps main's own default below, because only main changes that line.
 */
export type Edition = 'demo' | 'live';

const BRANCH_DEFAULT: Edition = 'live';

const asked = process.env.EXPO_PUBLIC_BEEMY_EDITION;
export const EDITION: Edition = asked === 'live' || asked === 'demo' ? asked : process.env.NODE_ENV === 'test' ? 'demo' : BRANCH_DEFAULT;
export const isDemo = EDITION === 'demo';
