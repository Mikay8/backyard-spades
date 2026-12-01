// Experience levels, picked on the welcome screen. Your level sets the
// starting difficulty (rank still raises the floor as you climb) and
// whether Grandma recommends the tutorial first.
import type { Difficulty } from './difficulty';

export type ExperienceLevel = 'new' | 'basics' | 'seasoned';

export interface ExperienceDef {
  id: ExperienceLevel;
  label: string;
  blurb: string;
  /** Difficulty this level starts you on. */
  difficulty: Difficulty;
  /** Grandma's recommendation: tutorial first, or straight into a game. */
  recommendTutorial: boolean;
  /** One line shown under the buttons once this level is picked. */
  note: string;
}

export const EXPERIENCE_LEVELS: ExperienceDef[] = [
  {
    id: 'new',
    label: 'New to Spades',
    blurb: 'Grandma teaches you as you play.',
    difficulty: 'easy',
    recommendTutorial: true,
    note: 'Starts on Easy — Grandma recommends the tutorial.',
  },
  {
    id: 'basics',
    label: 'I know the basics',
    blurb: 'Jump straight in.',
    difficulty: 'normal',
    recommendTutorial: false,
    note: 'Starts on Normal.',
  },
  {
    id: 'seasoned',
    label: 'I play a lot',
    blurb: 'A tougher table.',
    difficulty: 'hard',
    recommendTutorial: false,
    note: 'Starts on Hard — wins pay more Coins.',
  },
];

export const experienceDef = (id: ExperienceLevel): ExperienceDef =>
  EXPERIENCE_LEVELS.find((e) => e.id === id) ?? EXPERIENCE_LEVELS[0];

export const difficultyForExperience = (id: ExperienceLevel): Difficulty => experienceDef(id).difficulty;
