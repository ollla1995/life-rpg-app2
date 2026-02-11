
export type Sphere = string;

export type ColorTheme = 
  | 'rose' | 'amber' | 'blue' | 'orange' | 'emerald' 
  | 'purple' | 'cyan' | 'indigo' | 'pink' | 'slate' 
  | 'red' | 'green' | 'yellow' | 'teal' | 'sky' 
  | 'violet' | 'fuchsia' | 'lime';

export interface SphereConfig {
  id: string;
  name: string;
  icon: string; // FontAwesome class
  theme: ColorTheme;
}

export type SkillLevels = Record<string, number>;

export interface User {
  id: string;
  name: string;
  rank: 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
  skills: SkillLevels;
  sphereConfigs: SphereConfig[];
  totalXP: number;
}

export type TaskRank = 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';
export type TaskDifficulty = 'easy' | 'medium' | 'hard';

export interface Task {
  id: string;
  title: string;
  description: string;
  sphere: Sphere; // Now a string ID (e.g., 'Health')
  rank: TaskRank;           
  difficulty: TaskDifficulty; 
  history: Record<string, boolean>; 
  type: 'buff' | 'debuff'; 
  icon?: string; 
}

export interface Artifact {
  id: string;
  name: string;
  description: string;
  passiveBonus: number; 
  sphere: Sphere;
  owned: boolean;
  cost?: number;
}

export interface AppState {
  user: User;
  tasks: Task[];
  inventory: Artifact[];
}
