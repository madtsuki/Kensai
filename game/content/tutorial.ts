/** First-run tutorial steps, in display order. */
export const TUTORIAL_STEPS = ["move", "slash", "throw", "dodge", "pickup", "door"] as const;
export type TutorialStep = (typeof TUTORIAL_STEPS)[number];
