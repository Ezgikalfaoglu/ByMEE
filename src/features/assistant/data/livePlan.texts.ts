/**
 * Texts of screen 22 Live plan (BM-034). i18n keys: livePlan.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const livePlanTexts = (t: Translate) => ({
  back: t('livePlan.back'),
  live: t('livePlan.live'),
  now: t('livePlan.now'),
  plan: t('livePlan.plan'),
  approval: t('livePlan.approval'),
  changePlan: t('livePlan.changePlan'),
  stop: t('livePlan.stop'),
  reconnecting: t('livePlan.reconnecting'),
  checking: t('livePlan.checking'),
  offline: t('livePlan.offline'),
  loading: t('livePlan.loading'),
  loadError: t('livePlan.loadError'),
  retry: t('livePlan.retry'),
  chatTab: t('livePlan.chatTab'),
  viewLabel: t('livePlan.viewLabel'),
  found: (n: number) => (n === 1 ? t('livePlan.foundOne') : t('livePlan.found', { n })),
  best: t('livePlan.best'),
  source: (source: string) => t('livePlan.source', { source }),
  mic: t('livePlan.mic'),
  openHint: t('livePlan.openHint'),
  walk: (min: number) => t('livePlan.map.walk', { min }),
  drive: (min: number) => t('livePlan.map.drive', { min }),
  onMap: t('livePlan.map.onMap'),
  map: {
    you: t('livePlan.map.you'),
    demo: t('livePlan.map.demo'),
    traffic: {
      light: t('livePlan.map.trafficLight'),
      moderate: t('livePlan.map.trafficModerate'),
      heavy: t('livePlan.map.trafficHeavy'),
    },
  },
  gallery: {
    photo: (n: number, total: number) => t('livePlan.gallery.photo', { n, total }),
    prev: t('livePlan.gallery.prev'),
    next: t('livePlan.gallery.next'),
    sample: t('livePlan.gallery.sample'),
  },
  you: t('livePlan.you'),
  typing: (agent: string) => t('livePlan.typing', { agent }),
  timeLeft: (min: number) => t('livePlan.timeLeft', { min }),
  counterA11y: (done: number, total: number, min: number) => t('livePlan.counterA11y', { done, total, min }),
});

/** Texts of the option details opened from 22 Live plan. i18n keys: livePlan.option.* */
export const foundOptionTexts = (t: Translate) => ({
  ...livePlanTexts(t),
  title: t('livePlan.option.title'),
  price: t('livePlan.option.price'),
  foundOn: t('livePlan.option.foundOn'),
  yourAsk: t('livePlan.option.yourAsk'),
  whyBest: t('livePlan.option.whyBest'),
  others: t('livePlan.option.others'),
  backToPlan: t('livePlan.option.backToPlan'),
  details: t('livePlan.option.details'),
  fullText: t('livePlan.option.fullText'),
  useThis: t('livePlan.option.useThis'),
  from: (from: string) => t('livePlan.option.from', { from }),
  directions: t('livePlan.option.directions'),
  position: (n: number, total: number) => t('livePlan.option.position', { n, total }),
  prevOption: t('livePlan.option.prev'),
  nextOption: t('livePlan.option.next'),
  notFound: t('livePlan.option.notFound'),
});

export type FoundOptionTexts = ReturnType<typeof foundOptionTexts>;

export type LivePlanTexts = ReturnType<typeof livePlanTexts>;
