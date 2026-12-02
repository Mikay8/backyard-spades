// Experience levels: welcome-screen picks map to starting difficulties.
import { EXPERIENCE_LEVELS, difficultyForExperience, experienceDef } from '../experience';

describe('experience levels', () => {
  it('maps each level to its starting difficulty', () => {
    expect(difficultyForExperience('new')).toBe('easy');
    expect(difficultyForExperience('basics')).toBe('normal');
    expect(difficultyForExperience('seasoned')).toBe('hard');
  });
  it('recommends the tutorial only for new players', () => {
    expect(experienceDef('new').recommendTutorial).toBe(true);
    expect(experienceDef('basics').recommendTutorial).toBe(false);
    expect(experienceDef('seasoned').recommendTutorial).toBe(false);
  });
  it('every level has a label, blurb, and note', () => {
    for (const e of EXPERIENCE_LEVELS) {
      expect(e.label.length).toBeGreaterThan(0);
      expect(e.blurb.length).toBeGreaterThan(0);
      expect(e.note.length).toBeGreaterThan(0);
    }
  });
});
