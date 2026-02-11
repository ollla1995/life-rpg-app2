
import { TaskDifficulty, TaskRank } from '../types';

/**
 * Calculates XP reward based on difficulty.
 * Easy: +1
 * Medium: +3
 * Hard: +7
 */
export const getTaskXPReward = (difficulty: TaskDifficulty): number => {
  switch (difficulty) {
    case 'hard': return 7;
    case 'medium': return 3;
    case 'easy': 
    default: return 1;
  }
};

export const RANK_THRESHOLDS = [
  { rank: 'E', min: 0, max: 20 },
  { rank: 'D', min: 20, max: 40 },
  { rank: 'C', min: 40, max: 60 },
  { rank: 'B', min: 60, max: 80 },
  { rank: 'A', min: 80, max: 95 },
  { rank: 'S', min: 95, max: 100 }
] as const;

/**
 * Logic for Rank Calculation:
 * Average of all 9 spheres determines the rank.
 */
export const getRankFromLevel = (level: number): 'E' | 'D' | 'C' | 'B' | 'A' | 'S' => {
  const threshold = RANK_THRESHOLDS.find(t => level < t.max);
  return (threshold ? threshold.rank : 'S') as any;
};

export interface RankDetails {
  currentRank: string;
  nextRank: string | null;
  currentLevel: number;
  nextRankThreshold: number;
  pointsToNext: number;
  progressInRank: number; // 0 to 100% within the current rank bracket
}

/**
 * Returns detailed progression stats for a specific sphere level
 */
export const getRankDetails = (level: number): RankDetails => {
  // Find current bracket
  // We look for the first bracket where level < max. If level is 100, it falls to fallback (S)
  let bracket = RANK_THRESHOLDS.find(t => level < t.max);
  
  // Handle Max Level (S Rank 100%)
  if (!bracket && level >= 95) {
      bracket = RANK_THRESHOLDS[RANK_THRESHOLDS.length - 1];
      return {
          currentRank: 'S',
          nextRank: null,
          currentLevel: level,
          nextRankThreshold: 100,
          pointsToNext: 0,
          progressInRank: 100
      };
  }

  // Fallback for safety
  if (!bracket) bracket = RANK_THRESHOLDS[0];

  const currentRank = bracket.rank;
  const rankIndex = RANK_THRESHOLDS.indexOf(bracket);
  const nextBracket = RANK_THRESHOLDS[rankIndex + 1];

  // If there is no next bracket (S rank but not maxed out completely logic-wise, though handled above)
  if (!nextBracket) {
       return {
          currentRank: 'S',
          nextRank: null,
          currentLevel: level,
          nextRankThreshold: 100,
          pointsToNext: 100 - level,
          progressInRank: ((level - 95) / (100 - 95)) * 100
      };
  }
  
  const min = bracket.min;
  const max = bracket.max; // This is the start of the next rank
  
  const pointsToNext = max - level;
  const progressInRank = ((level - min) / (max - min)) * 100;

  return {
    currentRank,
    nextRank: nextBracket.rank,
    currentLevel: level,
    nextRankThreshold: max,
    pointsToNext,
    progressInRank
  };
};

/**
 * Ensures stats stay within 0-100 range
 */
export const clampSkill = (val: number): number => {
  return Math.max(0, Math.min(100, val));
};
