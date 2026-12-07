import type { Scenario } from './types';

/** Illustrative ranking data only; it is not a real studio or quote. */
export const samplePilatesScenario: Scenario = {
  id: 'sample-pilates-cankaya',
  title: 'Pilates studios near Çankaya',
  category: 'wellness',
  description: 'Compare sample options by budget, distance and schedule fit.',
  dataLabel: 'Sample data',
  criteria: [
    { id: 'budget', label: 'Fits the monthly budget', weight: 3, required: true },
    { id: 'distance', label: 'Distance from home', weight: 2 },
    { id: 'schedule', label: 'Schedule fit', weight: 1 },
  ],
  options: [
    { id: 'studio-a', title: 'Studio A (sample)', scores: { budget: 88, distance: 82, schedule: 70 } },
    { id: 'studio-b', title: 'Studio B (sample)', scores: { budget: 74, distance: 94, schedule: 92 } },
    { id: 'studio-c', title: 'Studio C (sample)', scores: { budget: 55, distance: 90, schedule: 85 }, failedRequirements: ['budget'] },
  ],
};
