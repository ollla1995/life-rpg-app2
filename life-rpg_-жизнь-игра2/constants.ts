
import { SphereConfig, Task, Artifact, User } from './types';

export const INITIAL_SPHERE_CONFIGS: SphereConfig[] = [
  { id: 'Здоровье', name: 'Здоровье', icon: 'fa-heart-pulse', theme: 'rose' },
  { id: 'Финансы', name: 'Финансы', icon: 'fa-coins', theme: 'amber' },
  { id: 'Проф. навыки', name: 'Проф. навыки', icon: 'fa-user-tie', theme: 'blue' },
  { id: 'Быт', name: 'Быт', icon: 'fa-house', theme: 'orange' },
  { id: 'Кругозор', name: 'Кругозор', icon: 'fa-plane-departure', theme: 'emerald' },
  { id: 'Харизма', name: 'Харизма', icon: 'fa-crown', theme: 'purple' },
  { id: 'Интеллект', name: 'Интеллект', icon: 'fa-brain', theme: 'cyan' },
  { id: 'Духовность', name: 'Духовность', icon: 'fa-spa', theme: 'indigo' },
  { id: 'Социализация', name: 'Социализация', icon: 'fa-users', theme: 'pink' }
];

export const INITIAL_USER: User = {
  id: 'u1',
  name: 'Player One',
  rank: 'E',
  sphereConfigs: INITIAL_SPHERE_CONFIGS,
  skills: {
    'Здоровье': 0,
    'Финансы': 0,
    'Проф. навыки': 0,
    'Быт': 0,
    'Кругозор': 0,
    'Харизма': 0,
    'Интеллект': 0,
    'Духовность': 0,
    'Социализация': 0,
  },
  totalXP: 0,
};

// SPHERE_ICONS removed as it is now part of User state (sphereConfigs)

export const INITIAL_TASKS: Task[] = [
  {
    id: 't1',
    title: 'Утренняя зарядка',
    description: 'Базовая разминка суставов (7-10 минут)',
    sphere: 'Здоровье',
    rank: 'C',
    difficulty: 'easy',
    type: 'buff',
    history: {},
    icon: 'fa-person-running'
  },
  {
    id: 't2',
    title: 'Генеральная уборка кухни',
    description: 'Полная очистка поверхностей и плиты',
    sphere: 'Быт',
    rank: 'B',
    difficulty: 'medium',
    type: 'buff',
    history: {},
    icon: 'fa-broom'
  },
  {
    id: 't3',
    title: 'Изучение React Docs',
    description: 'Глубокое погружение в новые хуки',
    sphere: 'Проф. навыки',
    rank: 'A',
    difficulty: 'hard',
    type: 'buff',
    history: {},
    icon: 'fa-code'
  },
  {
    id: 't4',
    title: 'Думскроллинг',
    description: 'Бесцельное листание ленты',
    sphere: 'Интеллект',
    rank: 'C',
    difficulty: 'medium', 
    type: 'debuff',
    history: {},
    icon: 'fa-mobile-screen'
  }
];

export const INITIAL_INVENTORY: Artifact[] = [
  {
    id: 'a1',
    name: 'Абонемент в спортзал',
    description: 'Пассивный бонус +15% к XP в сфере Здоровье.',
    sphere: 'Здоровье',
    passiveBonus: 15,
    owned: false
  },
  {
    id: 'a2',
    name: 'Курс скорочтения',
    description: 'Пассивный бонус +10% к XP в сфере Интеллект.',
    sphere: 'Интеллект',
    passiveBonus: 10,
    owned: false
  }
];

export const DATABASE_SCHEMA_JSON = {
  User: {
    id: "uuid",
    sphereConfigs: "Array<{id, name, icon, theme}>",
    skills: "Map<SphereID, Float (0-100)>",
  },
  Tasks: {
    id: "uuid",
    title: "string",
    sphere: "string (SphereID)",
    history: "Map<DateString, Boolean>",
    icon: "string"
  }
};
