
import React, { useState, useMemo } from 'react';
import { Sphere, User, Task, Artifact, TaskRank, TaskDifficulty, ColorTheme, SphereConfig } from './types';
import { INITIAL_USER, INITIAL_TASKS, INITIAL_INVENTORY, DATABASE_SCHEMA_JSON } from './constants';
import { getTaskXPReward, getRankFromLevel, clampSkill, getRankDetails } from './services/logicService';
import RadarChart from './components/RadarChart';

const App: React.FC = () => {
  const [user, setUser] = useState<User>(INITIAL_USER);
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [inventory, setInventory] = useState<Artifact[]>(INITIAL_INVENTORY);
  
  // Confirmation Modal State
  const [confirmArtifactId, setConfirmArtifactId] = useState<string | null>(null);

  // Task Year View State
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  // Stats Modal State
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [statsViewMode, setStatsViewMode] = useState<'month' | 'year'>('month');

  // RPG View Mode (List vs Tree)
  const [rpgViewMode, setRpgViewMode] = useState<'list' | 'tree'>('list');

  // --- MODAL STATES ---

  // Sphere Management Modal
  const [isSphereModalOpen, setIsSphereModalOpen] = useState(false);
  const [editingSphereId, setEditingSphereId] = useState<string | null>(null);
  const [sphereForm, setSphereForm] = useState<SphereConfig>({
      id: '',
      name: '',
      icon: 'fa-circle',
      theme: 'slate'
  });

  // Task Modal (Merged Habit/Quest)
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    sphere: '' as Sphere, // Initialized later
    rank: 'C' as TaskRank,
    difficulty: 'easy' as TaskDifficulty,
    type: 'buff' as 'buff' | 'debuff',
    icon: ''
  });

  // Artifact Modal
  const [isArtifactModalOpen, setIsArtifactModalOpen] = useState(false);
  const [editingArtifactId, setEditingArtifactId] = useState<string | null>(null);
  const [artifactForm, setArtifactForm] = useState({
    name: '',
    description: '',
    sphere: '' as Sphere,
    passiveBonus: 5,
    owned: false
  });

  // --- Date Logic ---
  const getWeeklyDates = () => {
    const dates = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        dates.push({
            iso: d.toISOString().split('T')[0],
            dayName: d.toLocaleDateString('ru-RU', { weekday: 'short' }),
            dayNum: d.getDate()
        });
    }
    return dates;
  };
  const weeklyDates = getWeeklyDates();

  const yearData = useMemo(() => {
    const year = new Date().getFullYear();
    const months = [];
    for(let m = 0; m < 12; m++) {
        const date = new Date(year, m, 1);
        const days = [];
        const monthName = date.toLocaleDateString('ru-RU', { month: 'long' });
        
        while(date.getMonth() === m) {
            days.push({
                iso: new Date(date).toISOString().split('T')[0],
                dayNum: date.getDate()
            });
            date.setDate(date.getDate() + 1);
        }
        months.push({ name: monthName, days });
    }
    return months;
  }, []);

  // Stats Data Generation
  const currentMonthData = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    const days = [];
    for(let i = 1; i <= daysInMonth; i++) {
        const d = new Date(year, month, i);
        days.push({
            iso: d.toISOString().split('T')[0],
            num: i,
            weekday: d.toLocaleDateString('ru-RU', { weekday: 'short' })
        });
    }
    return { name: now.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }), days };
  }, []);

  const getYearlyStats = (task: Task) => {
      const currentYear = new Date().getFullYear().toString();
      const completions = Object.keys(task.history).filter(date => date.startsWith(currentYear) && task.history[date]).length;
      const xpPerCompletion = getTaskXPReward(task.difficulty);
      const totalXP = completions * xpPerCompletion; 
      
      return { completions, totalXP };
  };

  // --- Actions ---

  const toggleTaskDate = (taskId: string, dateIso: string) => {
      const task = tasks.find(t => t.id === taskId);
      if (!task) return;

      const isChecking = !task.history[dateIso];

      // Update Task History
      setTasks(prev => prev.map(t => {
          if (t.id === taskId) {
              const newHistory = { ...t.history, [dateIso]: isChecking };
              if (!isChecking) delete newHistory[dateIso]; 
              return { ...t, history: newHistory };
          }
          return t;
      }));

      // Update User XP/Skills
      setUser(prev => {
          const newSkills = { ...prev.skills };
          const xpBase = getTaskXPReward(task.difficulty);
          
          // Calculate net change
          let delta = isChecking ? xpBase : -xpBase;
          
          if (task.type === 'debuff') {
             delta = -delta; 
          }

          // Apply to sphere
          // Ensure sphere exists in skills (if newly added)
          const currentSkill = newSkills[task.sphere] || 0;
          newSkills[task.sphere] = clampSkill(currentSkill + delta);
          
          const avg = (Object.values(newSkills) as number[]).reduce((a, b) => a + b, 0) / Object.keys(newSkills).length;

          return {
              ...prev,
              skills: newSkills,
              totalXP: Math.max(0, prev.totalXP + delta),
              rank: getRankFromLevel(avg)
          };
      });
  };

  const initiateArtifactPurchase = (id: string) => {
    const item = inventory.find(i => i.id === id);
    if (item?.owned) return;
    setConfirmArtifactId(id);
  };

  const confirmPurchase = () => {
    if (confirmArtifactId) {
      setInventory(prev => prev.map(a => a.id === confirmArtifactId ? { ...a, owned: true } : a));
      setConfirmArtifactId(null);
    }
  };

  const cancelPurchase = () => setConfirmArtifactId(null);

  // --- CRUD LOGIC ---

  // Spheres
  const openSphereModal = (sphereConfig?: SphereConfig) => {
      if (sphereConfig) {
          setEditingSphereId(sphereConfig.id);
          setSphereForm({ ...sphereConfig });
      } else {
          setEditingSphereId(null);
          setSphereForm({
              id: '',
              name: '',
              icon: 'fa-bolt',
              theme: 'slate'
          });
      }
      setIsSphereModalOpen(true);
  };

  const saveSphere = () => {
      if (!sphereForm.name) return;

      const newId = editingSphereId || sphereForm.name; // Use name as ID for simplicity if new
      
      setUser(prev => {
          let newConfigs = [...prev.sphereConfigs];
          const newSkills = { ...prev.skills };

          if (editingSphereId) {
              // Update
              newConfigs = newConfigs.map(c => c.id === editingSphereId ? { ...sphereForm, id: editingSphereId } : c);
              // Note: We don't change the ID in skills map to avoid breaking relations, 
              // but we updated the name/icon/theme.
          } else {
              // Create
              // Check if ID exists
              if (newConfigs.find(c => c.id === newId)) {
                  alert('Сфера с таким названием уже существует!');
                  return prev;
              }
              newConfigs.push({ ...sphereForm, id: newId });
              newSkills[newId] = 0; // Initialize skill level
          }

          return { ...prev, sphereConfigs: newConfigs, skills: newSkills };
      });

      setIsSphereModalOpen(false);
  };

  const deleteSphere = () => {
      if (!editingSphereId) return;
      if (!window.confirm(`Вы уверены? Это удалит сферу "${editingSphereId}" и ВСЕ связанные задачи!`)) return;

      // 1. Remove from User Configs and Skills
      setUser(prev => {
          const newConfigs = prev.sphereConfigs.filter(c => c.id !== editingSphereId);
          const newSkills = { ...prev.skills };
          delete newSkills[editingSphereId];
          return { ...prev, sphereConfigs: newConfigs, skills: newSkills };
      });

      // 2. Remove related Tasks
      setTasks(prev => prev.filter(t => t.sphere !== editingSphereId));

      // 3. Remove related Inventory
      setInventory(prev => prev.filter(i => i.sphere !== editingSphereId));

      setIsSphereModalOpen(false);
  };


  // Tasks
  const openTaskModal = (sphereId?: string, task?: Task) => {
      const defaultSphere = sphereId || user.sphereConfigs[0]?.id || '';
      if (task) {
          setEditingTaskId(task.id);
          setTaskForm({
              title: task.title,
              description: task.description,
              sphere: task.sphere,
              rank: task.rank,
              difficulty: task.difficulty,
              type: task.type,
              icon: task.icon || ''
          });
      } else {
          setEditingTaskId(null);
          setTaskForm({
            title: '',
            description: '',
            sphere: defaultSphere,
            rank: 'C',
            difficulty: 'easy',
            type: 'buff',
            icon: ''
          });
      }
      setIsTaskModalOpen(true);
  };

  const saveTask = () => {
      if (!taskForm.title) return;
      
      if (editingTaskId) {
          setTasks(prev => prev.map(t => t.id === editingTaskId ? { ...t, ...taskForm } : t));
      } else {
          const newTask: Task = {
              id: `task-${Date.now()}`,
              ...taskForm,
              history: {}
          };
          setTasks(prev => [...prev, newTask]);
      }
      setIsTaskModalOpen(false);
  };

  const deleteTask = () => {
      if (editingTaskId) {
          setTasks(prev => prev.filter(t => t.id !== editingTaskId));
          setIsTaskModalOpen(false);
      }
  };

  // Artifacts
  const openArtifactModal = (sphereId?: string, artifact?: Artifact) => {
      const defaultSphere = sphereId || user.sphereConfigs[0]?.id || '';
      if (artifact) {
          setEditingArtifactId(artifact.id);
          setArtifactForm({
              name: artifact.name,
              description: artifact.description,
              sphere: artifact.sphere,
              passiveBonus: artifact.passiveBonus,
              owned: artifact.owned
          });
      } else {
          setEditingArtifactId(null);
          setArtifactForm({
            name: '',
            description: '',
            sphere: defaultSphere,
            passiveBonus: 5,
            owned: false
          });
      }
      setIsArtifactModalOpen(true);
  };

  const saveArtifact = () => {
      if (!artifactForm.name) return;

      const artifactData: Artifact = {
          id: editingArtifactId || `art-${Date.now()}`,
          ...artifactForm
      };

      if (editingArtifactId) {
          setInventory(prev => prev.map(a => a.id === editingArtifactId ? artifactData : a));
      } else {
          setInventory(prev => [...prev, artifactData]);
      }
      setIsArtifactModalOpen(false);
  };

  const deleteArtifact = () => {
      if (editingArtifactId) {
          setInventory(prev => prev.filter(a => a.id !== editingArtifactId));
          setIsArtifactModalOpen(false);
      }
  };

  // --- HELPERS ---
  const getDifficultyColor = (diff: TaskDifficulty) => {
      switch(diff) {
          case 'easy': return 'text-green-400 bg-green-400/10 border-green-400/20';
          case 'medium': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
          case 'hard': return 'text-red-400 bg-red-400/10 border-red-400/20';
          default: return 'text-slate-400';
      }
  };

  const getRankColor = (rank: TaskRank) => {
      switch(rank) {
          case 'C': return 'text-slate-400 border-slate-700 bg-slate-800';
          case 'B': return 'text-blue-400 border-blue-700 bg-blue-900/30';
          case 'A': return 'text-purple-400 border-purple-700 bg-purple-900/30';
          case 'S': return 'text-yellow-400 border-yellow-700 bg-yellow-900/30';
          case 'SS': return 'text-orange-400 border-orange-700 bg-orange-900/30';
          case 'SSS': return 'text-rose-500 border-rose-700 bg-rose-900/30';
          default: return 'text-slate-400';
      }
  };

  const getSphereStyles = (theme: ColorTheme) => {
      switch(theme) {
          case 'rose': return { text: 'text-rose-400', border: 'border-rose-500/50', bg: 'bg-rose-500/10', iconBg: 'bg-rose-900/20', bar: 'bg-rose-500' };
          case 'amber': return { text: 'text-amber-400', border: 'border-amber-500/50', bg: 'bg-amber-500/10', iconBg: 'bg-amber-900/20', bar: 'bg-amber-500' };
          case 'blue': return { text: 'text-blue-400', border: 'border-blue-500/50', bg: 'bg-blue-500/10', iconBg: 'bg-blue-900/20', bar: 'bg-blue-500' };
          case 'orange': return { text: 'text-orange-400', border: 'border-orange-500/50', bg: 'bg-orange-500/10', iconBg: 'bg-orange-900/20', bar: 'bg-orange-500' };
          case 'emerald': return { text: 'text-emerald-400', border: 'border-emerald-500/50', bg: 'bg-emerald-500/10', iconBg: 'bg-emerald-900/20', bar: 'bg-emerald-500' };
          case 'purple': return { text: 'text-purple-400', border: 'border-purple-500/50', bg: 'bg-purple-500/10', iconBg: 'bg-purple-900/20', bar: 'bg-purple-500' };
          case 'cyan': return { text: 'text-cyan-400', border: 'border-cyan-500/50', bg: 'bg-cyan-500/10', iconBg: 'bg-cyan-900/20', bar: 'bg-cyan-500' };
          case 'indigo': return { text: 'text-indigo-400', border: 'border-indigo-500/50', bg: 'bg-indigo-500/10', iconBg: 'bg-indigo-900/20', bar: 'bg-indigo-500' };
          case 'pink': return { text: 'text-pink-400', border: 'border-pink-500/50', bg: 'bg-pink-500/10', iconBg: 'bg-pink-900/20', bar: 'bg-pink-500' };
          case 'red': return { text: 'text-red-400', border: 'border-red-500/50', bg: 'bg-red-500/10', iconBg: 'bg-red-900/20', bar: 'bg-red-500' };
          case 'green': return { text: 'text-green-400', border: 'border-green-500/50', bg: 'bg-green-500/10', iconBg: 'bg-green-900/20', bar: 'bg-green-500' };
          case 'yellow': return { text: 'text-yellow-400', border: 'border-yellow-500/50', bg: 'bg-yellow-500/10', iconBg: 'bg-yellow-900/20', bar: 'bg-yellow-500' };
          case 'teal': return { text: 'text-teal-400', border: 'border-teal-500/50', bg: 'bg-teal-500/10', iconBg: 'bg-teal-900/20', bar: 'bg-teal-500' };
          case 'sky': return { text: 'text-sky-400', border: 'border-sky-500/50', bg: 'bg-sky-500/10', iconBg: 'bg-sky-900/20', bar: 'bg-sky-500' };
          case 'violet': return { text: 'text-violet-400', border: 'border-violet-500/50', bg: 'bg-violet-500/10', iconBg: 'bg-violet-900/20', bar: 'bg-violet-500' };
          case 'fuchsia': return { text: 'text-fuchsia-400', border: 'border-fuchsia-500/50', bg: 'bg-fuchsia-500/10', iconBg: 'bg-fuchsia-900/20', bar: 'bg-fuchsia-500' };
          case 'lime': return { text: 'text-lime-400', border: 'border-lime-500/50', bg: 'bg-lime-500/10', iconBg: 'bg-lime-900/20', bar: 'bg-lime-500' };
          default: return { text: 'text-slate-400', border: 'border-slate-500/50', bg: 'bg-slate-500/10', iconBg: 'bg-slate-900/20', bar: 'bg-slate-500' };
      }
  };

  const getSphereConfig = (id: string) => user.sphereConfigs.find(c => c.id === id) || { id, name: id, icon: 'fa-question', theme: 'slate' as ColorTheme };

  const getTierName = (rank: TaskRank) => {
    if (rank === 'C') return 'Корни';
    if (rank === 'B') return 'Рост';
    return 'Мастерство';
  };

  // --- RENDERERS ---

  const renderSkillTree = () => {
    return (
        <div className="flex gap-6 overflow-x-auto pb-4 custom-scrollbar">
            {user.sphereConfigs.map(config => {
                const sphereTasks = tasks.filter(t => t.sphere === config.id);
                const styles = getSphereStyles(config.theme);
                const level = user.skills[config.id] || 0;
                
                // Detailed Rank Info
                const rankDetails = getRankDetails(level);

                // Group tasks by tiers
                const basicTasks = sphereTasks.filter(t => t.rank === 'C');
                const advancedTasks = sphereTasks.filter(t => t.rank === 'B');
                const masterTasks = sphereTasks.filter(t => ['A', 'S', 'SS', 'SSS'].includes(t.rank));

                return (
                    <div key={config.id} className="min-w-[220px] flex flex-col items-center bg-[#151515] rounded-xl border border-[#2a2a2a] p-4 shrink-0 relative overflow-hidden">
                        {/* Background Progress Fill (Global Sphere Level) */}
                        <div 
                            className={`absolute bottom-0 left-0 right-0 opacity-5 transition-all duration-700 pointer-events-none ${styles.bar}`} 
                            style={{ height: `${level}%` }}
                        ></div>

                        {/* Enhanced Header with Stats */}
                        <div 
                            className="flex flex-col items-center gap-3 mb-6 z-10 w-full"
                        >
                            <div 
                                className={`w-14 h-14 rounded-xl flex items-center justify-center border-2 shadow-lg cursor-pointer hover:scale-105 transition-transform ${styles.iconBg} ${styles.text} ${styles.border}`}
                                onClick={() => openSphereModal(config)}
                            >
                                <i className={`fas ${config.icon} text-xl`}></i>
                            </div>
                            
                            <div className="text-center w-full space-y-2">
                                <h3 className={`font-bold text-base ${styles.text}`}>{config.name}</h3>
                                
                                {/* Rank Progress Block */}
                                <div className="bg-[#1a1a1a]/80 backdrop-blur-sm rounded-lg p-2 border border-[#333] w-full">
                                    <div className="flex justify-between items-center text-xs font-bold text-slate-300 mb-1">
                                        <span>Rank {rankDetails.currentRank}</span>
                                        {rankDetails.nextRank ? (
                                             <span className="text-[10px] text-slate-500">
                                                To {rankDetails.nextRank}
                                             </span>
                                        ) : <span className="text-yellow-500">MAX</span>}
                                    </div>
                                    
                                    {/* Rank Progress Bar */}
                                    <div className="h-1.5 w-full bg-[#333] rounded-full overflow-hidden mb-1">
                                        <div 
                                            className={`h-full transition-all duration-500 ${styles.bar}`}
                                            style={{ width: `${rankDetails.progressInRank}%` }}
                                        ></div>
                                    </div>
                                    
                                    <div className="flex justify-between text-[9px] font-mono text-slate-500">
                                        <span>{rankDetails.currentLevel.toFixed(1)} / {rankDetails.nextRankThreshold} XP</span>
                                        {rankDetails.pointsToNext > 0 && <span>-{rankDetails.pointsToNext.toFixed(1)} left</span>}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Tree Structure */}
                        <div className="flex flex-col-reverse gap-4 w-full flex-1 justify-end z-10 relative">
                             {/* Connector Line */}
                             <div className="absolute left-1/2 top-0 bottom-4 w-0.5 -translate-x-1/2 bg-[#222] -z-10"></div>

                            {/* Tier 1: Roots (Basic) */}
                            <div className="flex flex-col items-center gap-2">
                                <div className="text-[10px] uppercase tracking-widest text-slate-600 font-bold bg-[#151515] px-2">Корни</div>
                                <div className="flex flex-wrap justify-center gap-2">
                                    {basicTasks.length > 0 ? basicTasks.map(t => (
                                        <div 
                                            key={t.id} 
                                            onClick={() => openTaskModal(config.id, t)}
                                            className="w-8 h-8 rounded bg-[#1a1a1a] border border-[#333] flex items-center justify-center cursor-pointer hover:border-slate-500 hover:bg-[#222] transition-colors relative group"
                                            title={`${t.title} (${t.rank})`}
                                        >
                                            <i className={`fas ${t.icon || config.icon} text-[10px] text-slate-400`}></i>
                                            {/* Tooltip */}
                                            <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-20 border border-[#333]">
                                                {t.title}
                                            </div>
                                        </div>
                                    )) : (
                                        <div 
                                            onClick={() => openTaskModal(config.id)}
                                            className="w-8 h-8 rounded border border-dashed border-[#333] flex items-center justify-center text-slate-600 cursor-pointer hover:text-slate-400 hover:border-slate-500"
                                        >
                                            <i className="fas fa-plus text-[10px]"></i>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Connector */}
                            <div className="h-4"></div>

                            {/* Tier 2: Trunk (Advanced) */}
                            <div className="flex flex-col items-center gap-2">
                                <div className="text-[10px] uppercase tracking-widest text-blue-900/70 font-bold bg-[#151515] px-2">Рост</div>
                                <div className="flex flex-wrap justify-center gap-2">
                                    {advancedTasks.map(t => (
                                        <div 
                                            key={t.id} 
                                            onClick={() => openTaskModal(config.id, t)}
                                            className={`w-10 h-10 rounded bg-[#1a1a1a] border flex items-center justify-center cursor-pointer hover:bg-[#222] transition-colors relative group ${styles.border}`}
                                            title={`${t.title} (${t.rank})`}
                                        >
                                            <i className={`fas ${t.icon || config.icon} text-xs ${styles.text}`}></i>
                                        </div>
                                    ))}
                                    {advancedTasks.length === 0 && (
                                         <div className="w-2 h-2 rounded-full bg-[#222]"></div>
                                    )}
                                </div>
                            </div>

                            {/* Connector */}
                            <div className="h-4"></div>

                            {/* Tier 3: Crown (Master) */}
                            <div className="flex flex-col items-center gap-2">
                                <div className="text-[10px] uppercase tracking-widest text-yellow-600/70 font-bold bg-[#151515] px-2">Мастерство</div>
                                <div className="flex flex-wrap justify-center gap-2">
                                    {masterTasks.map(t => (
                                        <div 
                                            key={t.id} 
                                            onClick={() => openTaskModal(config.id, t)}
                                            className={`w-12 h-12 rounded-lg bg-[#1a1a1a] border-2 flex items-center justify-center cursor-pointer hover:bg-[#222] transition-colors shadow-lg relative group ${styles.border}`}
                                            title={`${t.title} (${t.rank})`}
                                        >
                                            <i className={`fas ${t.icon || config.icon} text-sm ${styles.text}`}></i>
                                            <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#111] border border-[#333] flex items-center justify-center text-[8px] text-white font-bold">
                                                {t.rank}
                                            </div>
                                        </div>
                                    ))}
                                    {masterTasks.length === 0 && (
                                         <div className="w-2 h-2 rounded-full bg-[#222]"></div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
  };

  const renderRPGModeHeader = () => (
    <div className="mb-8 p-6 bg-[#191919] rounded-xl border border-[#333]">
        <div className="flex items-center justify-between mb-6">
             <h2 className="text-3xl font-bold text-slate-200">RPG Mode</h2>
             <div className="flex bg-[#111] p-1 rounded-lg border border-[#333]">
                <button 
                    onClick={() => setRpgViewMode('list')}
                    className={`px-3 py-1.5 text-xs font-bold rounded transition-all flex items-center gap-2 ${rpgViewMode === 'list' ? 'bg-[#333] text-white shadow' : 'text-slate-500 hover:text-slate-300'}`}
                >
                    <i className="fas fa-list-ul"></i> List
                </button>
                <button 
                    onClick={() => setRpgViewMode('tree')}
                    className={`px-3 py-1.5 text-xs font-bold rounded transition-all flex items-center gap-2 ${rpgViewMode === 'tree' ? 'bg-[#333] text-white shadow' : 'text-slate-500 hover:text-slate-300'}`}
                >
                    <i className="fas fa-sitemap"></i> Tree
                </button>
            </div>
        </div>
        
        {rpgViewMode === 'list' ? (
            <div className="flex flex-col md:flex-row gap-8">
                <div className="flex-1 space-y-3">
                    <div className="flex items-center justify-between text-sm text-slate-400 mb-2 border-b border-gray-700 pb-2">
                        <span>Характеристики и навыки</span>
                        <button 
                            onClick={() => openSphereModal()}
                            className="text-[10px] bg-[#333] hover:bg-[#444] text-slate-300 px-2 py-1 rounded transition-colors flex items-center gap-1"
                        >
                            <i className="fas fa-cog"></i> Настроить
                        </button>
                    </div>
                    {user.sphereConfigs.map((config) => {
                        const val = user.skills[config.id] || 0;
                        const styles = getSphereStyles(config.theme);
                        return (
                            <div 
                                key={config.id} 
                                className="flex items-center justify-between group cursor-pointer hover:bg-[#222] p-1 rounded -mx-1 transition-colors"
                                onClick={() => openSphereModal(config)}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-6 h-6 rounded-full flex items-center justify-center border border-[#333] shadow-sm ${styles.iconBg} ${styles.text}`}>
                                        <i className={`fas ${config.icon} text-[10px]`}></i>
                                    </div>
                                    <span className={`font-medium ${styles.text}`}>{config.name}</span>
                                </div>
                                <div className="flex items-center gap-4 w-1/2">
                                    <span className="text-slate-400 font-mono text-sm w-8 text-right">{val.toFixed(0)}</span>
                                    <div className="flex-1 h-1.5 bg-[#2a2a2a] rounded-full overflow-hidden">
                                        <div 
                                            className={`h-full rounded-full transition-all duration-500 ${styles.bar}`}
                                            style={{ width: `${val}%` }}
                                        ></div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="flex-1 h-80 bg-[#111] rounded-xl border border-[#222] relative overflow-hidden flex flex-col items-center justify-center">
                    <h3 className="absolute top-4 text-slate-400 font-medium">Визуализация баланса</h3>
                    <div className="w-full h-full p-4">
                        <RadarChart data={user.skills} />
                    </div>
                </div>
            </div>
        ) : (
            renderSkillTree()
        )}
    </div>
  );

  const renderSphereCard = (config: SphereConfig) => {
    const sphereLevel = user.skills[config.id] || 0;
    const sphereTasks = tasks.filter(t => t.sphere === config.id);
    const sphereInventory = inventory.filter(i => i.sphere === config.id);
    const styles = getSphereStyles(config.theme);

    return (
        <div key={config.id} className={`bg-[#191919] rounded-xl p-5 border ${styles.border} flex flex-col gap-6 shadow-sm hover:shadow-md transition-shadow duration-300`}>
            <div>
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center border border-[#333] ${styles.iconBg} ${styles.text}`}>
                            <i className={`fas ${config.icon}`}></i>
                        </div>
                        <h3 className={`text-lg font-bold ${styles.text}`}>{config.name}</h3>
                    </div>
                    <button onClick={() => openSphereModal(config)} className="text-slate-600 hover:text-slate-400">
                        <i className="fas fa-ellipsis-v text-xs"></i>
                    </button>
                </div>
                <div className="flex items-center gap-2 text-xs">
                    <span className={`font-mono ${styles.text}`}>{sphereLevel.toFixed(1)}</span>
                    <div className="flex-1 h-1 bg-[#2a2a2a] rounded-full">
                        <div className={`h-full rounded-full ${styles.bar}`} style={{width: `${sphereLevel}%`}}></div>
                    </div>
                </div>
            </div>

            {/* Combined Tasks Section */}
            <div className="space-y-3">
                <div className="flex items-center justify-between text-slate-500 text-sm border-b border-[#2a2a2a] pb-2">
                    <span className="flex items-center gap-2"><i className="fas fa-list-ul"></i> Задачи & Привычки</span>
                    <button onClick={() => openTaskModal(config.id)} className="hover:text-white transition-colors bg-[#222] px-2 py-0.5 rounded text-xs border border-[#333]">
                        <i className="fas fa-plus mr-1"></i> Добавить
                    </button>
                </div>
                
                {sphereTasks.length === 0 ? (
                    <p className="text-xs text-slate-600 italic pl-2 py-2">Нет активных задач</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr>
                                    <th className="text-[10px] text-slate-500 font-normal pb-2 uppercase tracking-wider pl-1">Rank</th>
                                    <th className="text-[10px] text-slate-500 font-normal pb-2 uppercase tracking-wider w-1/3">Название</th>
                                    {weeklyDates.map(d => (
                                        <th key={d.iso} className="text-[10px] text-center text-slate-500 font-normal pb-2 min-w-[20px]">
                                            {d.dayName}
                                        </th>
                                    ))}
                                    <th className="w-8"></th> 
                                </tr>
                            </thead>
                            <tbody>
                                {sphereTasks.map(t => (
                                    <tr key={t.id} className="border-t border-[#2a2a2a] group hover:bg-[#222] transition-colors">
                                        <td className="py-2 pl-1 align-middle">
                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${getRankColor(t.rank)}`}>
                                                {t.rank}
                                            </span>
                                        </td>
                                        <td className="py-2 pr-2 align-middle">
                                            <div 
                                                className="cursor-pointer flex items-start gap-2" 
                                                onClick={() => openTaskModal(config.id, t)}
                                                title={t.description}
                                            >
                                                <div className={`w-5 h-5 rounded flex items-center justify-center shrink-0 mt-0.5 ${t.type === 'debuff' ? 'bg-red-900/20 text-red-500' : 'bg-blue-900/20 text-blue-500'}`}>
                                                    <i className={`fas ${t.icon || config.icon} text-[10px]`}></i>
                                                </div>
                                                <div>
                                                    <div className={`text-xs font-medium truncate max-w-[100px] ${t.type === 'debuff' ? 'text-red-300' : 'text-slate-300'}`}>
                                                        {t.title}
                                                    </div>
                                                    <div className="flex items-center gap-1 mt-0.5">
                                                        <span className={`text-[9px] px-1 rounded border ${getDifficultyColor(t.difficulty)}`}>
                                                            {t.difficulty === 'easy' ? '+1' : t.difficulty === 'medium' ? '+3' : '+7'} XP
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        {weeklyDates.map(d => {
                                            const isChecked = !!t.history[d.iso];
                                            return (
                                                <td key={d.iso} className="text-center py-2 align-middle">
                                                    <div 
                                                        onClick={() => toggleTaskDate(t.id, d.iso)}
                                                        className={`w-4 h-4 mx-auto rounded-sm cursor-pointer transition-all border border-[#444] shadow-sm ${
                                                            isChecked 
                                                                ? (t.type === 'buff' ? 'bg-green-600 border-green-500 shadow-[0_0_5px_rgba(34,197,94,0.5)]' : 'bg-red-500 border-red-400 shadow-[0_0_5px_rgba(239,68,68,0.5)]') 
                                                                : 'bg-[#1a1a1a] hover:bg-[#333]'
                                                        }`}
                                                    >
                                                        {isChecked && <i className="fas fa-check text-[10px]"></i>}
                                                    </div>
                                                </td>
                                            );
                                        })}
                                        <td className="text-right py-2 flex gap-1 justify-end align-middle">
                                             <button onClick={() => openTaskModal(config.id, t)} className="text-slate-600 hover:text-white opacity-0 group-hover:opacity-100 transition-all"><i className="fas fa-pencil-alt text-[10px]"></i></button>
                                             <button onClick={() => setExpandedTaskId(t.id)} className="text-slate-600 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all"><i className="far fa-calendar-alt text-[10px]"></i></button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Artifacts Section */}
            <div className="space-y-2 mt-4">
                 <div className="flex items-center justify-between text-slate-500 text-sm border-t border-[#333] pt-4">
                    <span className="flex items-center gap-2"><i className="fas fa-magic"></i> Артефакты</span>
                    <div className="flex gap-2">
                        <button onClick={() => openArtifactModal(config.id)} className="hover:text-white"><i className="fas fa-plus text-xs"></i></button>
                        <i className="fas fa-ellipsis-h text-xs"></i>
                    </div>
                </div>

                {sphereInventory.length === 0 && <p className="text-xs text-slate-600 italic pl-2">Пусто</p>}

                {sphereInventory.map(art => (
                    <div key={art.id} className="flex items-center justify-between pl-1 group hover:bg-[#222] p-1 rounded transition-colors">
                        <div className="flex items-center gap-2">
                             <i className={`far fa-file text-xs ${art.owned ? 'text-slate-400' : 'text-slate-600'}`}></i>
                             <span className={`text-sm ${art.owned ? 'text-slate-300' : 'text-slate-500 line-through decoration-slate-700'} cursor-pointer`} onClick={() => openArtifactModal(config.id, art)}>{art.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={() => openArtifactModal(config.id, art)} className="text-slate-600 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                <i className="fas fa-pencil-alt text-[10px]"></i>
                            </button>
                            <input 
                                type="checkbox" 
                                checked={art.owned} 
                                onChange={() => !art.owned && initiateArtifactPurchase(art.id)}
                                className="accent-blue-500 bg-transparent border-slate-600 rounded cursor-pointer"
                            />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
  }

  // --- MODALS RENDER ---

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-slate-200 font-sans selection:bg-blue-500/30">
        
      <header className="max-w-[1600px] mx-auto pt-8 px-6 pb-4 border-b border-[#333] flex justify-between items-end">
         <div>
             <h1 className="text-4xl font-black tracking-tighter text-white mb-1">LIFE <span className="text-red-500">RPG</span></h1>
             <p className="text-xs font-mono text-slate-500 uppercase tracking-widest">Neural Architect System v2.0</p>
         </div>
         <div className="flex items-end gap-6">
             <button 
                onClick={() => setIsStatsModalOpen(true)}
                className="text-xs font-bold text-slate-400 hover:text-white border border-[#333] hover:border-slate-500 bg-[#191919] px-4 py-2 rounded transition-all flex items-center gap-2"
             >
                <i className="fas fa-chart-line"></i> Statistics
             </button>
             <div className="text-right">
                 <div className="text-xs text-slate-500 uppercase tracking-widest mb-1">Total Rank</div>
                 <div className="text-3xl font-bold text-white leading-none">{user.rank}</div>
             </div>
         </div>
      </header>  

      <main className="max-w-[1600px] mx-auto p-6 space-y-8">
        {renderRPGModeHeader()}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {user.sphereConfigs.map(config => renderSphereCard(config))}
        </div>

        <div className="mt-12 pt-8 border-t border-[#333]">
             <h3 className="text-slate-500 uppercase tracking-widest text-xs font-bold mb-4">System Documentation</h3>
             <pre className="text-[10px] text-slate-600 font-mono bg-[#111] p-4 rounded-lg overflow-x-auto border border-[#222]">
                {JSON.stringify(DATABASE_SCHEMA_JSON, null, 2)}
             </pre>
        </div>
      </main>

      {/* CONFIRM PURCHASE MODAL */}
      {confirmArtifactId && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[60] backdrop-blur-sm p-4">
          <div className="bg-[#191919] max-w-sm w-full p-6 rounded-xl border border-yellow-600/30 shadow-2xl">
            <div className="text-center mb-6">
              <div className="w-12 h-12 bg-yellow-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <i className="fas fa-unlock text-yellow-500 text-lg"></i>
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Разблокировать артефакт?</h3>
              <p className="text-slate-400 text-xs">
                Это действие активирует постоянный бонус к сфере.
              </p>
            </div>
            <div className="flex gap-3">
              <button onClick={cancelPurchase} className="flex-1 py-2 rounded-lg bg-[#2a2a2a] hover:bg-[#333] text-white text-sm transition-colors">Отмена</button>
              <button onClick={confirmPurchase} className="flex-1 py-2 rounded-lg bg-yellow-600 hover:bg-yellow-500 text-white text-sm font-bold transition-colors">Активировать</button>
            </div>
          </div>
        </div>
      )}

      {/* SPHERE MANAGEMENT MODAL */}
      {isSphereModalOpen && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[75] backdrop-blur-sm p-4">
              <div className="bg-[#191919] max-w-md w-full p-6 rounded-xl border border-[#333] shadow-2xl overflow-y-auto max-h-[90vh]">
                  <h3 claitingSphereId ? 'Редактировать сферу' : 'Новая сфера'}
                  </h3>
                  <div className="space-y-4">
                      <div>
                          <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Название (ID)</label>
                          <input 
                              type="text" 
                              value={sphereForm.name}
                              onChange={(e) => setSphereForm({...sphereForm, name: e.target.value})}
                              className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none transition-colors"
                              disabled={!!editingSphereId} // ID cannot change after creation for simplicity in this demo
                          />
                          {editingSphereId && <p className="text-[10px] text-slate-600 mt-1">Название нельзя изменить после создания</p>}
                      </div>
                      
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Иконка (FontAwesome Class)</label>
                        <div className="flex gap-2">
                             <div className="w-10 h-10 rounded bg-[#222] border border-[#333] flex items-center justify-center shrink-0">
                                 <i className={`fas ${sphereForm.icon} text-slate-300`}></i>
                             </div>
                             <input 
                                type="text" 
                                value={sphereForm.icon}
                                onChange={(e) => setSphereForm({...sphereForm, icon: e.target.value})}
                                placeholder="fa-bolt"
                                className="flex-1 bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none transition-colors"
                            />
                        </div>
                      </div>

                      <div>
                          <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Цветовая тема</label>
                          <div className="grid grid-cols-6 gap-2">
                              {['slate', 'rose', 'amber', 'green', 'blue', 'indigo', 'purple', 'fuchsia', 'pink', 'red', 'orange', 'yellow', 'lime', 'emerald', 'teal', 'cyan', 'sky', 'violet'].map((color) => (
                                  <button
                                      key={color}
                                      onClick={() => setSphereForm({...sphereForm, theme: color as ColorTheme})}
                                      className={`w-8 h-8 rounded-full border-2 transition-transform hover:scale-110 ${sphereForm.theme === color ? 'border-white scale-110' : 'border-transparent'}`}
                                      style={{ backgroundColor: color === 'slate' ? '#475569' : `var(--color-${color}-500, ${color})` }}
                                      title={color}
                                  >
                                      <div className={`w-full h-full rounded-full opacity-80`} style={{background: color}}></div>
                                  </button>
                              ))}
                          </div>
                      </div>
                  </div>

                  <div className="flex gap-3 mt-8">
                     {editingSphereId && (
                        <button onClick={deleteSphere} className="px-4 py-2 rounded bg-red-900/30 hover:bg-red-900/50 text-red-500 text-sm transition-colors border border-red-900/50">
                            <i className="fas fa-trash"></i>
                        </button>
                    )}
                    <button onClick={() => setIsSphereModalOpen(false)} className="flex-1 py-2 rounded bg-[#2a2a2a] hover:bg-[#333] text-white text-sm transition-colors">Отмена</button>
                    <button onClick={saveSphere} className="flex-1 py-2 rounded bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold transition-colors">Сохранить</button>
                </div>
              </div>
          </div>
      )}

      {/* GLOBAL STATS MODAL */}
      {isStatsModalOpen && (
          <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-[80] backdrop-blur-md p-4">
              <div className="bg-[#151515] w-full max-w-6xl h-[90vh] rounded-2xl border border-[#333] shadow-2xl flex flex-col">
                  {/* Stats Header */}
                  <div className="p-6 border-b border-[#333] flex justify-between items-center bg-[#191919] rounded-t-2xl">
                      <div>
                          <h2 className="text-2xl font-bold text-white mb-1">Global Performance</h2>
                          <p className="text-xs text-slate-400 uppercase tracking-widest">Dashboard & Analytics</p>
                      </div>
                      <div className="flex items-center gap-4">
                          <div className="flex bg-[#111] p-1 rounded-lg border border-[#333]">
                              <button 
                                onClick={() => setStatsViewMode('month')}
                                className={`px-4 py-1.5 text-xs font-bold rounded transition-all ${statsViewMode === 'month' ? 'bg-[#333] text-white shadow' : 'text-slate-500 hover:text-slate-300'}`}
                              >
                                  Monthly Matrix
                              </button>
                              <button 
                                onClick={() => setStatsViewMode('year')}
                                className={`px-4 py-1.5 text-xs font-bold rounded transition-all ${statsViewMode === 'year' ? 'bg-[#333] text-white shadow' : 'text-slate-500 hover:text-slate-300'}`}
                              >
                                  Yearly Summary
                              </button>
                          </div>
                          <button onClick={() => setIsStatsModalOpen(false)} className="w-8 h-8 rounded-full bg-[#222] hover:bg-[#333] flex items-center justify-center text-slate-400 hover:text-white transition-colors">
                              <i className="fas fa-times"></i>
                          </button>
                      </div>
                  </div>

                  {/* Stats Body */}
                  <div className="flex-1 overflow-auto p-6 bg-[#0f0f0f]">
                      {statsViewMode === 'month' ? (
                          <div className="min-w-[1000px]">
                               <div className="flex items-center mb-6">
                                    <h3 className="text-xl font-bold text-white capitalize">{currentMonthData.name}</h3>
                               </div>
                               
                               <div className="border border-[#333] rounded-xl overflow-hidden bg-[#151515]">
                                    <div className="grid grid-cols-[250px_1fr] border-b border-[#333] bg-[#1a1a1a]">
                                        <div className="p-3 text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center">Task</div>
                                        <div className="grid" style={{ gridTemplateColumns: `repeat(${currentMonthData.days.length}, 1fr)` }}>
                                            {currentMonthData.days.map(d => (
                                                <div key={d.num} className="text-center py-2 border-l border-[#2a2a2a]">
                                                    <div className="text-[10px] text-slate-500 mb-1">{d.weekday}</div>
                                                    <div className="text-xs font-bold text-slate-300">{d.num}</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {user.sphereConfigs.map(config => {
                                        const sphereTasks = tasks.filter(t => t.sphere === config.id);
                                        // Removed filtering here to show all spheres in month view as well if desired, 
                                        // but focusing on year view request. Keeping month view compact if empty is usually preferred,
                                        // but let's be consistent and show all if that was the intent.
                                        // However, month view table structure breaks if no tasks. 
                                        // I'll keep Month view hiding empty to avoid broken UI, and focus fix on Year view where it's cards.
                                        if (!sphereTasks.length) return null;
                                        
                                        const styles = getSphereStyles(config.theme);

                                        return (
                                            <React.Fragment key={config.id}>
                                                 <div className={`px-3 py-1.5 border-b border-[#2a2a2a] bg-[#111] flex items-center gap-2 ${styles.text}`}>
                                                    <i className={`fas ${config.icon} text-xs`}></i>
                                                    <span className="text-[10px] font-bold uppercase tracking-widest">{config.name}</span>
                                                 </div>
                                                 {sphereTasks.map(task => (
                                                    <div key={task.id} className="grid grid-cols-[250px_1fr] border-b border-[#2a2a2a] hover:bg-[#1a1a1a] transition-colors group">
                                                        <div className="p-3 flex flex-col justify-center border-r border-[#2a2a2a]">
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <i className={`fas ${task.icon || config.icon} text-slate-500 text-xs`}></i>
                                                                <div className="text-sm font-medium text-slate-200 truncate">{task.title}</div>
                                                            </div>
                                                            <div className="text-[10px] text-slate-500 flex items-center gap-2">
                                                                <span className={`w-2 h-2 rounded-full ${task.type === 'buff' ? 'bg-green-500' : 'bg-red-500'}`}></span>
                                                                {task.rank}
                                                            </div>
                                                        </div>
                                                        <div className="grid" style={{ gridTemplateColumns: `repeat(${currentMonthData.days.length}, 1fr)` }}>
                                                            {currentMonthData.days.map(d => {
                                                                const isChecked = !!task.history[d.iso];
                                                                return (
                                                                    <div key={d.iso} className="border-l border-[#2a2a2a] p-1 flex items-center justify-center">
                                                                        <div 
                                                                            onClick={() => toggleTaskDate(task.id, d.iso)}
                                                                            className={`w-6 h-6 rounded flex items-center justify-center cursor-pointer transition-all ${
                                                                                isChecked 
                                                                                ? (task.type === 'buff' ? 'bg-green-600/20 border border-green-500/50 text-green-500' : 'bg-red-600/20 border border-red-500/50 text-red-500')
                                                                                : 'bg-[#111] hover:bg-[#222]'
                                                                            }`}
                                                                        >
                                                                            {isChecked && <i className="fas fa-check text-[10px]"></i>}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                 ))}
                                            </React.Fragment>
                                        );
                                    })}
                               </div>
                          </div>
                      ) : (
                          <div className="space-y-8">
                              {user.sphereConfigs.map(config => {
                                  const sphereTasks = tasks.filter(t => t.sphere === config.id);
                                  // Removed the check `if (sphereTasks.length === 0) return null;` to show all spheres
                                  const styles = getSphereStyles(config.theme);

                                  return (
                                      <div key={config.id} className="rounded-xl border border-[#333] overflow-hidden bg-[#151515]">
                                          <div className={`p-4 border-b border-[#333] bg-[#1a1a1a] flex items-center justify-between ${styles.border} border-l-4`}>
                                               <div className="flex items-center gap-3">
                                                   <div className={`w-8 h-8 rounded-lg bg-[#222] flex items-center justify-center ${styles.text} ${styles.iconBg}`}>
                                                       <i className={`fas ${config.icon}`}></i>
                                                   </div>
                                                   <h3 className="text-lg font-bold text-slate-200">{config.name}</h3>
                                               </div>
                                               <div className="text-xs text-slate-500 uppercase tracking-widest font-bold">
                                                  {sphereTasks.length} Tasks
                                               </div>
                                          </div>
                                          
                                          {sphereTasks.length > 0 ? (
                                              <table className="w-full text-left border-collapse">
                                                  <thead className="bg-[#1a1a1a]/50 border-b border-[#2a2a2a]">
                                                       <tr>
                                                            <th className="p-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest w-1/3">Task</th>
                                                            <th className="p-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Уровень</th>
                                                            <th className="p-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Rank</th>
                                                            <th className="p-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Completions</th>
                                                            <th className="p-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">XP Earned</th>
                                                        </tr>
                                                  </thead>
                                                  <tbody className="divide-y divide-[#2a2a2a]">
                                                      {sphereTasks.map(task => {
                                                           const stats = getYearlyStats(task);
                                                           return (
                                                               <tr key={task.id} className="hover:bg-[#1f1f1f] transition-colors">
                                                                    <td className="p-4">
                                                                        <div className="flex items-center gap-3">
                                                                             <div className="w-8 h-8 rounded bg-[#222] flex items-center justify-center text-slate-400">
                                                                                 <i className={`fas ${task.icon || config.icon}`}></i>
                                                                             </div>
                                                                             <div>
                                                                                 <div className="font-medium text-slate-200">{task.title}</div>
                                                                                 <div className="text-xs text-slate-500">{task.description}</div>
                                                                             </div>
                                                                        </div>
                                                                    </td>
                                                                    <td className="p-4">
                                                                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                                                                            {getTierName(task.rank)}
                                                                        </span>
                                                                    </td>
                                                                    <td className="p-4">
                                                                        <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getRankColor(task.rank)}`}>
                                                                            {task.rank}
                                                                        </span>
                                                                    </td>
                                                                    <td className="p-4 text-right font-mono text-white text-lg">{stats.completions}</td>
                                                                    <td className="p-4 text-right">
                                                                        <span className={`font-mono font-bold ${task.type === 'buff' ? 'text-green-400' : 'text-red-400'}`}>
                                                                            {task.type === 'buff' ? '+' : ''}{task.type === 'debuff' ? '-' : ''}{stats.totalXP} XP
                                                                        </span>
                                                                    </td>
                                                               </tr>
                                                           );
                                                      })}
                                                  </tbody>
                                              </table>
                                          ) : (
                                              <div className="p-8 text-center text-slate-500 text-sm italic">
                                                  Нет активных задач в этой сфере
                                              </div>
                                          )}
                                      </div>
                                  );
                              })}
                          </div>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* TASK MODAL */}
      {isTaskModalOpen && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[70] backdrop-blur-sm p-4">
            <div className="bg-[#191919] max-w-md w-full p-6 rounded-xl border border-[#333] shadow-2xl overflow-y-auto max-h-[90vh]">
                <h3 className="text-lg font-bold text-white mb-6 border-b border-[#333] pb-2">{editingTaskId ? 'Редактировать задачу' : 'Новая задача'}</h3>
                <div className="space-y-4">
                    <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Название</label>
                        <input 
                            type="text" 
                            value={taskForm.title}
                            onChange={(e) => setTaskForm({...taskForm, title: e.target.value})}
                            className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none transition-colors"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Сфера</label>
                        <div className="relative">
                            <select 
                                value={taskForm.sphere}
                                onChange={(e) => setTaskForm({...taskForm, sphere: e.target.value as Sphere})}
                                className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none appearance-none transition-colors"
                            >
                                {user.sphereConfigs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Иконка (FontAwesome Class)</label>
                        <div className="flex gap-2">
                             <div className="w-10 h-10 rounded bg-[#222] border border-[#333] flex items-center justify-center shrink-0">
                                 <i className={`fas ${taskForm.icon || getSphereConfig(taskForm.sphere).icon} text-slate-300`}></i>
                             </div>
                             <input 
                                type="text" 
                                value={taskForm.icon}
                                onChange={(e) => setTaskForm({...taskForm, icon: e.target.value})}
                                placeholder="Например: fa-dumbbell"
                                className="flex-1 bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none transition-colors"
                            />
                        </div>
                        <p className="text-[10px] text-slate-600 mt-1">Оставьте пустым, чтобы использовать иконку сферы.</p>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                             <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Ранг (Мастерство)</label>
                             <select 
                                value={taskForm.rank}
                                onChange={(e) => setTaskForm({...taskForm, rank: e.target.value as TaskRank})}
                                className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none appearance-none transition-colors font-mono"
                            >
                                <option value="C">C - Basic</option>
                                <option value="B">B - Advanced</option>
                                <option value="A">A - Expert</option>
                                <option value="S">S - Master</option>
                                <option value="SS">SS - Grandmaster</option>
                                <option value="SSS">SSS - Legend</option>
                            </select>
                        </div>
                         <div>
                            <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Сложность (XP)</label>
                            <select 
                                value={taskForm.difficulty}
                                onChange={(e) => setTaskForm({...taskForm, difficulty: e.target.value as TaskDifficulty})}
                                className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none appearance-none transition-colors"
                            >
                                <option value="easy">Легкая (+1 XP)</option>
                                <option value="medium">Средняя (+3 XP)</option>
                                <option value="hard">Сложная (+7 XP)</option>
                            </select>
                        </div>
                    </div>

                     <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Тип воздействия</label>
                        <div className="flex gap-2">
                            <button 
                                onClick={() => setTaskForm({...taskForm, type: 'buff'})}
                                className={`flex-1 py-2 text-xs rounded border transition-colors ${taskForm.type === 'buff' ? 'bg-green-900/30 border-green-500 text-green-400' : 'bg-[#111] border-[#333] text-slate-500'}`}
                            >
                                <i className="fas fa-arrow-up mr-2"></i> Buff (Полезное)
                            </button>
                            <button 
                                onClick={() => setTaskForm({...taskForm, type: 'debuff'})}
                                className={`flex-1 py-2 text-xs rounded border transition-colors ${taskForm.type === 'debuff' ? 'bg-red-900/30 border-red-500 text-red-400' : 'bg-[#111] border-[#333] text-slate-500'}`}
                            >
                                <i className="fas fa-arrow-down mr-2"></i> Debuff (Вредное)
                            </button>
                        </div>
                     </div>

                    <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Описание / Заметки</label>
                        <textarea 
                            value={taskForm.description}
                            onChange={(e) => setTaskForm({...taskForm, description: e.target.value})}
                            className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none h-20 resize-none transition-colors"
                        />
                    </div>
                </div>
                <div className="flex gap-3 mt-8">
                     {editingTaskId && (
                        <button onClick={deleteTask} className="px-4 py-2 rounded bg-red-900/30 hover:bg-red-900/50 text-red-500 text-sm transition-colors border border-red-900/50">
                            <i className="fas fa-trash"></i>
                        </button>
                    )}
                    <button onClick={() => setIsTaskModalOpen(false)} className="flex-1 py-2 rounded bg-[#2a2a2a] hover:bg-[#333] text-white text-sm transition-colors">Отмена</button>
                    <button onClick={saveTask} className="flex-1 py-2 rounded bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold transition-colors">Сохранить</button>
                </div>
            </div>
          </div>
      )}

      {/* ARTIFACT MODAL */}
      {isArtifactModalOpen && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[70] backdrop-blur-sm p-4">
            <div className="bg-[#191919] max-w-md w-full p-6 rounded-xl border border-[#333] shadow-2xl overflow-y-auto max-h-[90vh]">
                <h3 className="text-lg font-bold text-white mb-6 border-b border-[#333] pb-2">{editingArtifactId ? 'Редактировать артефакт' : 'Новый артефакт'}</h3>
                <div className="space-y-4">
                    <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Название</label>
                        <input 
                            type="text" 
                            value={artifactForm.name}
                            onChange={(e) => setArtifactForm({...artifactForm, name: e.target.value})}
                            className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none transition-colors"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Сфера</label>
                        <div className="relative">
                            <select 
                                value={artifactForm.sphere}
                                onChange={(e) => setArtifactForm({...artifactForm, sphere: e.target.value as Sphere})}
                                className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none appearance-none transition-colors"
                            >
                                {user.sphereConfigs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Пассивный бонус (%)</label>
                        <input 
                            type="number" 
                            value={artifactForm.passiveBonus}
                            onChange={(e) => setArtifactForm({...artifactForm, passiveBonus: Number(e.target.value)})}
                            className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none transition-colors"
                        />
                    </div>
                     <div>
                        <label className="block text-[10px] uppercase tracking-wider text-slate-500 mb-1">Описание</label>
                        <textarea 
                            value={artifactForm.description}
                            onChange={(e) => setArtifactForm({...artifactForm, description: e.target.value})}
                            className="w-full bg-[#111] border border-[#333] rounded p-2 text-sm text-white focus:border-blue-500 outline-none h-20 resize-none transition-colors"
                        />
                    </div>
                     <div className="flex items-center gap-3 bg-[#111] p-3 rounded border border-[#333]">
                        <input 
                            type="checkbox"
                            checked={artifactForm.owned}
                            onChange={(e) => setArtifactForm({...artifactForm, owned: e.target.checked})}
                            className="accent-blue-500 w-4 h-4"
                        />
                        <label className="text-sm text-slate-300">Уже куплен / активирован</label>
                    </div>
                </div>
                <div className="flex gap-3 mt-8">
                     {editingArtifactId && (
                        <button onClick={deleteArtifact} className="px-4 py-2 rounded bg-red-900/30 hover:bg-red-900/50 text-red-500 text-sm transition-colors border border-red-900/50">
                            <i className="fas fa-trash"></i>
                        </button>
                    )}
                    <button onClick={() => setIsArtifactModalOpen(false)} className="flex-1 py-2 rounded bg-[#2a2a2a] hover:bg-[#333] text-white text-sm transition-colors">Отмена</button>
                    <button onClick={saveArtifact} className="flex-1 py-2 rounded bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold transition-colors">Сохранить</button>
                </div>
            </div>
          </div>
      )}

      {/* TASK YEAR VIEW MODAL */}
      {expandedTaskId && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-[80] backdrop-blur-md p-4">
            {(() => {
                const task = tasks.find(t => t.id === expandedTaskId);
                if (!task) return null;
                const config = getSphereConfig(task.sphere);
                
                return (
                    <div className="bg-[#151515] w-full max-w-5xl h-[85vh] rounded-2xl border border-[#333] shadow-2xl flex flex-col">
                        <div className="p-6 border-b border-[#333] flex justify-between items-start">
                            <div>
                                <div className="flex items-center gap-3 mb-1">
                                    <div className="w-10 h-10 rounded bg-[#222] flex items-center justify-center border border-[#333]">
                                        <i className={`fas ${task.icon || config.icon} text-slate-300`}></i>
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-3">
                                            <h2 className="text-2xl font-bold text-white">{task.title}</h2>
                                            <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider ${task.type === 'buff' ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'}`}>
                                                {task.type === 'buff' ? 'Buff' : 'Debuff'}
                                            </span>
                                        </div>
                                        <p className="text-slate-400 text-sm mt-1">{task.description}</p>
                                    </div>
                                </div>
                            </div>
                            <button onClick={() => setExpandedTaskId(null)} className="w-8 h-8 rounded-full bg-[#222] hover:bg-[#333] flex items-center justify-center text-slate-400 hover:text-white transition-colors">
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {yearData.map((month, mIdx) => (
                                    <div key={mIdx} className="bg-[#1e1e1e] rounded-xl p-4 border border-[#2a2a2a]">
                                        <h4 className="text-sm font-bold text-slate-300 mb-3 capitalize">{month.name}</h4>
                                        <div className="grid grid-cols-7 gap-1">
                                            {month.days.map((day) => {
                                                const isChecked = !!task.history[day.iso];
                                                return (
                                                    <div 
                                                        key={day.iso}
                                                        onClick={() => toggleTaskDate(task.id, day.iso)}
                                                        className={`aspect-square rounded-sm text-[10px] flex items-center justify-center cursor-pointer transition-colors border
                                                            ${isChecked 
                                                                ? (task.type === 'buff' ? 'bg-green-600 border-green-500 text-white' : 'bg-red-600 border-red-500 text-white')
                                                                : 'bg-[#111] border-[#333] text-slate-600 hover:border-slate-500'
                                                            }`}
                                                        title={day.iso}
                                                    >
                                                        {day.dayNum}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                         <div className="p-4 border-t border-[#333] bg-[#111] rounded-b-2xl flex justify-between items-center text-xs text-slate-500">
                            <div>Всего выполнено: <span className="text-white font-mono text-sm">{Object.values(task.history).filter(Boolean).length}</span> раз(а)</div>
                            <div>2024 Year View</div>
                        </div>
                    </div>
                );
            })()}
        </div>
      )}
    </div>
  );
};

export default App;ssName="text-lg font-bold text-white mb-6 border-b border-[#333] pb-2">
                      {ed
