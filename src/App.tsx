/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from './lib/firebase';
import { 
  onAuthStateChanged, 
  User as FirebaseUser, 
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { 
  doc, 
  onSnapshot, 
  setDoc, 
  updateDoc, 
  collection, 
  addDoc, 
  serverTimestamp, 
  query, 
  where, 
  orderBy,
  runTransaction,
  getDocs,
  limit
} from 'firebase/firestore';
import { 
  Camera,
  Play, 
  RotateCw, 
  Timer, 
  HelpCircle, 
  Gift, 
  Settings, 
  ChevronLeft,
  Coins,
  Wallet,
  Trophy,
  ArrowRight,
  HandCoins,
  Key
} from 'lucide-react';

// --- Types ---
type View = 'HOME' | 'WATCH_WIN' | 'LUCKY_SPIN' | 'HOURLY_BONUS' | 'QUIZZES' | 'DAILY_QUEST' | 'WITHDRAW' | 'ADMIN' | 'PROFILE';

interface Task {
  id: string;
  name: string;
  reward: number;
  icon: any;
  color: string;
  view: View;
  subtitle: string;
}

interface WithdrawalRequest {
  id: string;
  userName: string;
  upiId: string;
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  date: string;
}

const TASKS: Task[] = [
  { id: '1', name: 'Watch & Win', subtitle: 'Earn coins', reward: 0.5, icon: Play, color: 'bg-orange-100 text-orange-600', view: 'WATCH_WIN' },
  { id: '2', name: 'Lucky Spin', subtitle: 'Spin the wheel', reward: 5, icon: RotateCw, color: 'bg-indigo-100 text-indigo-600', view: 'LUCKY_SPIN' },
  { id: '3', name: 'Hourly Bonus', subtitle: 'Come back daily', reward: 200, icon: Timer, color: 'bg-blue-100 text-blue-600', view: 'HOURLY_BONUS' },
  { id: '4', name: 'Quizzes', subtitle: 'Test your knowledge', reward: 10, icon: HelpCircle, color: 'bg-rose-100 text-rose-600', view: 'QUIZZES' },
  { id: '5', name: 'Daily Quest', subtitle: 'Complete daily goal', reward: 5, icon: Gift, color: 'bg-purple-100 text-purple-600', view: 'DAILY_QUEST' },
  { id: '6', name: 'Special category', subtitle: 'Admin Panel', reward: 0, icon: Key, color: 'bg-slate-100 text-slate-600', view: 'ADMIN' },
];

// --- Components ---

export default function App() {
  const [currentView, setCurrentView] = useState<View>('HOME');
  const [coins, setCoins] = useState(1450.80);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [upiId, setUpiId] = useState("");
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [unlockedWatchSlots, setUnlockedWatchSlots] = useState(['w1']);
  const [doneTasks, setDoneTasks] = useState<string[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [photoURL, setPhotoURL] = useState("");
  const [referralCode, setReferralCode] = useState("");

  // Auth Group States
  const [authMode, setAuthMode] = useState<'LOGIN' | 'SIGNUP'>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [referralInput, setReferralInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  // Auth Listener
  useEffect(() => {
    return onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
      setIsAdmin(firebaseUser?.email?.toLowerCase() === "yashchate63@gmail.com");
    });
  }, []);

  // Data Sync (User Profile)
  useEffect(() => {
    if (!user) return;

    const userRef = doc(db, 'users', user.uid);
    
    return onSnapshot(userRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setCoins(data.coins);
        setDoneTasks(data.doneTasks || []);
        if (data.upiId) setUpiId(data.upiId);
        if (data.photoURL) setPhotoURL(data.photoURL);
        if (data.referralCode) setReferralCode(data.referralCode);
        
        // Reset tasks if it's a new day
        const today = new Date().toDateString();
        if (data.lastActiveDate !== today) {
          updateDoc(userRef, {
            doneTasks: [],
            lastActiveDate: today
          });
        }
      } else {
        // Initialize new user
        const generatedCode = user.uid.substring(0, 6).toUpperCase();
        setDoc(userRef, {
          coins: 1450.8,
          doneTasks: [],
          upiId: "",
          photoURL: "",
          referralCode: generatedCode,
          displayName: user.displayName || "New User",
          email: user.email,
          lastActiveDate: new Date().toDateString()
        });
      }
    }, (error) => {
      console.error("Firestore Listen Error:", error);
    });
  }, [user]);

  // Data Sync (Withdrawals)
  useEffect(() => {
    if (!user) return;

    let q;
    if (isAdmin) {
      q = query(collection(db, 'withdrawals'), orderBy('timestamp', 'desc'));
    } else {
      q = query(collection(db, 'withdrawals'), where('userId', '==', user.uid), orderBy('timestamp', 'desc'));
    }

    return onSnapshot(q, (snapshot) => {
      const reqs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as WithdrawalRequest[];
      setWithdrawalRequests(reqs);
    }, (error) => {
      console.error("Withdrawals Listen Error:", error);
      // Fallback: try without sorting if sorting fails (likely index error)
      if (error.message.includes('index')) {
        const fallbackQ = isAdmin 
          ? query(collection(db, 'withdrawals'))
          : query(collection(db, 'withdrawals'), where('userId', '==', user.uid));
        onSnapshot(fallbackQ, (snap) => {
          const reqs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as WithdrawalRequest[];
          setWithdrawalRequests(reqs);
        });
      }
    });
  }, [user, isAdmin]);

  const completeTaskAndReward = useCallback(async (taskId: string, rewardAmount: number, isSubTask: boolean = false) => {
    if (!user) {
      alert("Auth error. Please login again.");
      return;
    }
    
    // If it's a main task (id 1-5) and already done, block
    if (!isSubTask && doneTasks.includes(taskId)) {
       alert("Task already completed for today!");
       return;
    }

    const userRef = doc(db, 'users', user.uid);
    try {
      await runTransaction(db, async (transaction) => {
        const sfDoc = await transaction.get(userRef);
        if (!sfDoc.exists()) {
           // Should not happen for authenticated users, but safety first
           transaction.set(userRef, {
             coins: rewardAmount,
             doneTasks: isSubTask ? [] : [taskId],
             upiId: "",
             photoURL: "",
             referralCode: user.uid.substring(0, 6).toUpperCase(),
             displayName: user.displayName || "User",
             email: user.email,
             lastActiveDate: new Date().toDateString()
           });
           return;
        }

        const data = sfDoc.data();
        const currentCoins = data.coins || 0;
        const currentTasks = data.doneTasks || [];
        
        const updateData: any = {
          coins: parseFloat((currentCoins + rewardAmount).toFixed(2))
        };

        if (!isSubTask && !currentTasks.includes(taskId)) {
          updateData.doneTasks = [...currentTasks, taskId];
        }

        transaction.update(userRef, updateData);
      });
      console.log(`Task ${taskId} completed. Reward: ${rewardAmount}`);
    } catch (e) {
      console.error("Reward Transaction Failed:", e);
      alert("Server sync failed. Please try again with a better connection.");
    }
  }, [user, doneTasks]);

  const addCoins = useCallback(async (amount: number) => {
    await completeTaskAndReward("BONUS", amount, true);
  }, [completeTaskAndReward]);

  const markTaskDone = useCallback(async (taskId: string) => {
    await completeTaskAndReward(taskId, 0, false);
  }, [completeTaskAndReward]);

  // Load Ads Script
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://pl29125789.profitablecpmratenetwork.com/1b/1c/38/1b1c381381787f0e6761aeeda56b842a.js';
    script.async = true;
    document.body.appendChild(script);
    
    return () => {
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, []);

  const handleNavigate = (view: View, taskId?: string) => {
    if (!user) {
      alert("Please login first!");
      return;
    }
    if (taskId && doneTasks.includes(taskId) && view !== 'ADMIN' && view !== 'WITHDRAW') {
      alert("This task is already completed for today! Please come back tomorrow.");
      return;
    }
    setCurrentView(view);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <RotateCw className="w-10 h-10 text-emerald-600 animate-spin" />
          <p className="text-slate-400 font-bold uppercase tracking-widest text-xs animate-pulse">Launching App...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const handleAuth = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthError('');
      setIsAuthLoading(true);
      try {
        if (authMode === 'SIGNUP') {
          if (!fullName) throw new Error("Please enter your full name");
          
          let referrerId = null;
          if (referralInput.trim()) {
            const q = query(collection(db, 'users'), where('referralCode', '==', referralInput.trim().toUpperCase()), limit(1));
            const snap = await getDocs(q);
            if (snap.empty) {
              throw new Error("Invalid referral code!");
            }
            referrerId = snap.docs[0].id;
          }

          const userCred = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(userCred.user, { displayName: fullName });

          // Distribute referral rewards if applicable
          if (referrerId) {
            const referrerRef = doc(db, 'users', referrerId);
            await runTransaction(db, async (transaction) => {
              const referrerDoc = await transaction.get(referrerRef);
              if (referrerDoc.exists()) {
                const currentCoins = referrerDoc.data().coins || 0;
                transaction.update(referrerRef, { coins: currentCoins + 50 });
              }
            });
            // Also give signup bonus to the new user who used a code
            const userRef = doc(db, 'users', userCred.user.uid);
            await setDoc(userRef, {
               coins: 1500.8, // 1450.8 + 50 signup bonus
               doneTasks: [],
               upiId: "",
               photoURL: "",
               referralCode: userCred.user.uid.substring(0, 6).toUpperCase(),
               displayName: fullName,
               email: email,
               referredBy: referrerId,
               lastActiveDate: new Date().toDateString()
            });
          }
        } else {
          await signInWithEmailAndPassword(auth, email, password);
        }
      } catch (err: any) {
        setAuthError(err.message || "An error occurred during authentication");
      } finally {
        setIsAuthLoading(false);
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-8 sm:p-10 rounded-3xl shadow-xl w-full max-w-md text-center border border-slate-100"
        >
          <div className="w-20 h-20 bg-emerald-100 rounded-3xl flex items-center justify-center mx-auto mb-6">
            <Coins className="text-emerald-600 w-10 h-10" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 mb-2">Online Paisa Kamao</h1>
          <p className="text-slate-500 mb-8 font-medium">
            {authMode === 'LOGIN' ? 'Welcome back! Log in to continue' : 'Join us and start earning coins'}
          </p>
          
          <form onSubmit={handleAuth} className="space-y-4 text-left">
            {authMode === 'SIGNUP' && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Full Name</label>
                <input 
                  type="text" 
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                  placeholder="Enter your name"
                />
              </div>
            )}
            
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Email Address</label>
              <input 
                type="email" 
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                placeholder="you@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Password</label>
              <input 
                type="password" 
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                placeholder="••••••••"
              />
            </div>

            {authMode === 'SIGNUP' && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Referral Code (Optional)</label>
                <input 
                  type="text" 
                  value={referralInput}
                  onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                  placeholder="EX: A1B2C3"
                />
              </div>
            )}

            {authError && (
              <p className="text-xs text-rose-500 font-bold px-2">{authError}</p>
            )}

            <button 
              type="submit"
              disabled={isAuthLoading}
              className="w-full bg-emerald-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-emerald-100 flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-95 transition-all mt-4"
            >
              {isAuthLoading ? <RotateCw className="w-5 h-5 animate-spin" /> : (authMode === 'LOGIN' ? 'SIGN IN' : 'CREATE ACCOUNT')}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-2">
            <span className="text-sm text-slate-500">
              {authMode === 'LOGIN' ? "Don't have an account?" : "Already have an account?"}
            </span>
            <button 
              onClick={() => {
                setAuthMode(authMode === 'LOGIN' ? 'SIGNUP' : 'LOGIN');
                setAuthError('');
              }}
              className="text-sm font-bold text-emerald-600 hover:underline"
            >
              {authMode === 'LOGIN' ? 'Sign Up' : 'Log In'}
            </button>
          </div>
          
          <p className="mt-10 text-[10px] text-slate-400 font-bold uppercase tracking-widest italic">Build v2.1 • Secure Auth</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header className="professional-header">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center shadow-inner">
            <Coins className="text-emerald-600 w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Online Paisa Kamao</h1>
        </div>
        <div className="flex space-x-4 items-center">
          <button 
            onClick={() => signOut(auth)}
            className="p-3 bg-white/10 rounded-xl hover:bg-white/20 transition-colors text-white"
            title="Logout"
          >
            <RotateCw className="w-5 h-5" />
          </button>
          
          <div 
            onClick={() => handleNavigate('PROFILE')}
            className="w-10 h-10 bg-emerald-700/50 rounded-xl overflow-hidden border border-white/20 cursor-pointer hover:border-white transition-all flex items-center justify-center relative shadow-inner shadow-emerald-900/10"
          >
            {photoURL ? (
              <img src={photoURL} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <HandCoins className="text-white/40 w-6 h-6" />
            )}
          </div>

          <div className="text-right hidden sm:block">
            <p className="text-[10px] uppercase font-bold opacity-70 tracking-widest leading-none">Welcome back</p>
            <p className="text-sm font-bold truncate max-w-[120px]">{user.displayName || "User"}</p>
          </div>
          <div className="relative cursor-pointer hover:opacity-80 transition-opacity" onClick={() => handleNavigate('ADMIN')}>
            <Settings className="h-6 w-6 text-white" />
            {isAdmin && <span className="absolute -top-1 -right-1 w-3 h-3 bg-rose-500 border-2 border-emerald-600 rounded-full"></span>}
          </div>
        </div>
      </header>

      <main className="flex-1 p-6 md:p-8 overflow-y-auto">
        <AnimatePresence mode="wait">
          {currentView === 'HOME' && (
            <motion.div
              key="home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              {/* Left Column: Balance & Refer */}
              <div className="lg:col-span-4 space-y-6">
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
                  <p className="text-slate-500 text-sm font-medium mb-1 uppercase tracking-wider">Total Balance</p>
                  <h2 className="text-4xl font-extrabold text-slate-900 mb-6">{coins.toLocaleString('en-IN', { minimumFractionDigits: 2 })} Coins</h2>
                  <button 
                    onClick={() => handleNavigate('WITHDRAW')}
                    className="w-full btn-primary"
                  >
                    Withdraw Now
                  </button>
                </div>

                <div className="bg-indigo-600 p-6 rounded-3xl shadow-sm text-white relative overflow-hidden group">
                  <div className="relative z-10">
                    <p className="text-indigo-100 text-sm font-medium mb-1">Refer & Earn</p>
                    <h3 className="text-xl font-bold mb-4">Invite your friends and get 50 Coins per join</h3>
                    <div className="bg-white/20 p-3 rounded-xl border border-white/30 flex justify-between items-center group-hover:bg-white/30 transition-colors">
                      <code className="font-mono font-bold tracking-widest uppercase">{referralCode || '......'}</code>
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText(referralCode);
                          alert("Code copied to clipboard!");
                        }}
                        className="bg-white text-indigo-600 px-3 py-1 rounded-lg text-xs font-bold active:scale-95 transition-transform"
                      >
                        COPY
                      </button>
                    </div>
                  </div>
                  <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-white/10 rounded-full"></div>
                </div>
              </div>

              {/* Right Column: Stats & Tasks */}
              <div className="lg:col-span-8 space-y-6">
                <div className="grid grid-cols-3 gap-4">
                  {[
                    { label: 'Daily Bonus', value: '+5.00 Coins', icon: Trophy, color: 'text-orange-600 bg-orange-100' },
                    { label: 'Tasks Done', value: '12', icon: Play, color: 'text-blue-600 bg-blue-100' },
                    { label: 'Total Referrals', value: '28', icon: HandCoins, color: 'text-purple-600 bg-purple-100' },
                  ].map((stat, i) => (
                    <div key={i} className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col items-center justify-center text-center shadow-sm">
                      <div className={`w-10 h-10 ${stat.color} rounded-full flex items-center justify-center mb-2`}>
                        <stat.icon className="w-5 h-5" />
                      </div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tight">{stat.label}</p>
                      <p className="font-bold text-slate-800">{stat.value}</p>
                    </div>
                  ))}
                </div>

                <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
                  <div className="p-5 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white z-10">
                    <h3 className="font-bold text-slate-800">Earning Tasks</h3>
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full uppercase tracking-wider">Updated 2m ago</span>
                  </div>
                  
                  {/* Ad Banner Container - Many CPM networks look for indexed bodies or specific containers */}
          <div id="container-ad-banner" className="w-full flex justify-center py-4 bg-slate-50 rounded-2xl border border-slate-100 min-h-[50px] mb-6">
             <div className="text-[8px] font-bold text-slate-300 uppercase tracking-widest mt-auto mb-1">Sponsored Content</div>
          </div>

          <div className="divide-y divide-slate-100">
                    {TASKS.map((task) => {
                      const isDone = doneTasks.includes(task.id);
                      return (
                        <div 
                          key={task.id} 
                          onClick={() => handleNavigate(task.view, task.id)}
                          className={`p-5 flex items-center hover:bg-slate-50 cursor-pointer group transition-colors ${isDone ? 'opacity-50 grayscale' : ''}`}
                        >
                          <div className={`w-14 h-14 ${task.color} rounded-xl flex-shrink-0 flex items-center justify-center group-hover:shadow-inner transition-colors`}>
                            <task.icon className="w-7 h-7" />
                          </div>
                          <div className="ml-4 flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-slate-900 group-hover:text-emerald-600 transition-colors">{task.name}</h4>
                              {isDone && <span className="text-[8px] font-black bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded uppercase tracking-widest">Done</span>}
                            </div>
                            <p className="text-sm text-slate-500">{task.subtitle}</p>
                          </div>
                          <button 
                            className={`px-6 py-2 rounded-xl text-sm font-bold active:scale-95 transition-transform ${isDone ? 'bg-slate-200 text-slate-400' : 'bg-slate-900 text-white'}`}
                          >
                            {isDone ? 'FINISHED' : 'START'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* --- Sub-Views --- */}
          {currentView === 'WATCH_WIN' && (
            <WatchAndWin 
              onBack={() => handleNavigate('HOME')} 
              onReward={(r, taskId) => {
                // For Watch & Win, we use slots w1, w2, w3, w4
                // We reward coins for each, but only unlock next. 
                // The master task '1' is marked done in onCompleteTask.
                completeTaskAndReward(taskId, r, true); 
              }} 
              onCompleteTask={() => completeTaskAndReward('1', 0, false)}
              unlockedSlots={unlockedWatchSlots}
              onUnlockNext={(currentId) => {
                const nextId = `w${parseInt(currentId.replace('w', '')) + 1}`;
                if (!unlockedWatchSlots.includes(nextId)) {
                  setUnlockedWatchSlots(prev => [...prev, nextId]);
                }
              }}
            />
          )}
          {currentView === 'LUCKY_SPIN' && (
            <LuckySpin onBack={() => handleNavigate('HOME')} onReward={(r) => {
              completeTaskAndReward('2', r, false);
            }} />
          )}
          {currentView === 'HOURLY_BONUS' && (
            <HourlyBonus onBack={() => handleNavigate('HOME')} onReward={(r) => {
              completeTaskAndReward('3', r, false);
            }} />
          )}
          {currentView === 'QUIZZES' && (
            <Quizzes onBack={() => handleNavigate('HOME')} onReward={(r) => {
              completeTaskAndReward('4', r, false);
            }} />
          )}
          {currentView === 'DAILY_QUEST' && (
            <DailyQuest onBack={() => handleNavigate('HOME')} onReward={(r) => {
              completeTaskAndReward('5', r, false);
            }} />
          )}
          {currentView === 'WITHDRAW' && (
            <WithdrawView 
              onBack={() => handleNavigate('HOME')} 
              coins={coins} 
              upiId={upiId}
              onUpdateUpi={(newUpi) => {
                const userRef = doc(db, 'users', user.uid);
                updateDoc(userRef, { upiId: newUpi });
              }}
              onWithdraw={async (amount, cost) => {
                if (!upiId || upiId.trim() === '' || !upiId.includes('@')) {
                  alert("Please enter a valid UPI ID (e.g., name@okaxis)");
                  return;
                }
                
                if (coins < cost) {
                   alert(`Insufficient coins! You need ${cost} coins.`);
                   return;
                }

                const userRef = doc(db, 'users', user.uid);
                try {
                  await runTransaction(db, async (transaction) => {
                    const userDoc = await transaction.get(userRef);
                    if (!userDoc.exists()) throw new Error("User not found");
                    
                    const currentCoins = userDoc.data().coins || 0;
                    if (currentCoins < cost) throw new Error("Insufficient balance at transaction time.");

                    // 1. Deduct coins
                    transaction.update(userRef, { 
                      coins: parseFloat((currentCoins - cost).toFixed(2))
                    });
                    
                    // 2. Create withdrawal record
                    const newWithdrawalRef = doc(collection(db, 'withdrawals'));
                    transaction.set(newWithdrawalRef, {
                      userId: user.uid,
                      userName: user.displayName || "User",
                      upiId: upiId,
                      amount: amount,
                      status: 'PENDING',
                      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
                      timestamp: serverTimestamp()
                    });
                  });
                  
                  alert(`Successfully withdrawn ${amount} Coins! Your request is being processed.`);
                } catch (e: any) {
                  console.error(e);
                  alert(`Withdrawal failed: ${e.message || "Please check your connection."}`);
                }
              }}
            />
          )}
          {currentView === 'ADMIN' && (
            <AdminPanel 
              onBack={() => handleNavigate('HOME')} 
              requests={withdrawalRequests}
              adminEmail={user.email || ""}
              updateRequestStatus={async (id, status) => {
                const reqRef = doc(db, 'withdrawals', id);
                try {
                  await updateDoc(reqRef, { status });
                  alert(`Request ${status}`);
                } catch (e) {
                  alert("Failed to update status. Check permissions.");
                }
              }}
            />
          )}
          {currentView === 'PROFILE' && (
            <ProfileView 
              onBack={() => handleNavigate('HOME')}
              user={user}
              upiId={upiId}
              photoURL={photoURL}
              onUpdateUpi={(newUpi) => {
                const userRef = doc(db, 'users', user.uid);
                updateDoc(userRef, { upiId: newUpi });
              }}
              onUpdatePhoto={(url) => {
                const userRef = doc(db, 'users', user.uid);
                updateDoc(userRef, { photoURL: url });
              }}
            />
          )}
        </AnimatePresence>
      </main>

      <nav className="bg-white border-t border-slate-200 px-6 sm:px-10 py-4 flex justify-between items-center sticky bottom-0 z-20">
        <button onClick={() => setCurrentView('HOME')} className={`flex flex-col items-center space-y-1 ${currentView === 'HOME' ? 'text-emerald-600' : 'text-slate-400'}`}>
          <Play className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase tracking-widest">Home</span>
        </button>
        <button onClick={() => setCurrentView('WITHDRAW')} className={`flex flex-col items-center space-y-1 ${currentView === 'WITHDRAW' ? 'text-emerald-600' : 'text-slate-400'}`}>
          <Wallet className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase tracking-widest">Wallet</span>
        </button>
        <div className="relative -top-10 w-16 h-16 bg-emerald-600 rounded-full border-8 border-slate-50 flex items-center justify-center text-white shadow-xl active:scale-90 transition-transform cursor-pointer">
          <RotateCw className="w-8 h-8" />
        </div>
        <button className="flex flex-col items-center space-y-1 text-slate-400 opacity-50 cursor-not-allowed">
          <ChevronLeft className="w-6 h-6 rotate-180" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#64748b]">History</span>
        </button>
        <button onClick={() => setCurrentView('PROFILE')} className={`flex flex-col items-center space-y-1 ${currentView === 'PROFILE' ? 'text-emerald-600' : 'text-slate-400'}`}>
          <HandCoins className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase tracking-widest">Profile</span>
        </button>
      </nav>
    </div>
  );
}

// --- View Components ---

function ViewHeader({ title, onBack, subtitle }: { title: string, onBack: () => void, subtitle?: string }) {
  return (
    <div className="flex flex-col gap-2 mb-6">
       <button onClick={onBack} className="self-start text-slate-500 hover:text-emerald-600 flex items-center gap-1 transition-colors">
        <ChevronLeft size={20} />
        <span className="text-xs font-bold uppercase tracking-wider">Back to Home</span>
      </button>
      <div className="pt-2">
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">{title}</h1>
        {subtitle && <p className="text-slate-500 font-medium">{subtitle}</p>}
      </div>
    </div>
  );
}

function WatchAndWin({ onBack, onReward, onCompleteTask, unlockedSlots, onUnlockNext }: { 
  onBack: () => void, 
  onReward: (n: number, id: string) => void,
  onCompleteTask: () => void,
  unlockedSlots: string[],
  onUnlockNext: (id: string) => void
}) {
  const [isWatching, setIsWatching] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [currentReward, setCurrentReward] = useState(0);
  const [currentId, setCurrentId] = useState('');

  const watchTasks = [
    { id: 'w1', reward: 1.5 },
    { id: 'w2', reward: 2.0 },
    { id: 'w3', reward: 3.5 },
    { id: 'w4', reward: 5.0 },
  ];

  const handleWatch = (id: string, reward: number) => {
    setIsWatching(true);
    setCurrentReward(reward);
    setCurrentId(id);
    
    // Simulate CPM Ad interaction
    try {
      const adTab = window.open('https://www.profitablecpmratenetwork.com/kv3p5y56w?key=1b1c381381787f0e6761aeeda56b842a', '_blank');
      if (adTab) {
        adTab.blur();
        window.focus();
      }
    } catch(e) {}

    setTimeout(() => {
      setShowVideo(true);
      setIsWatching(false);
    }, 1500);
  };

  const handleCompleteAd = () => {
    setShowVideo(false);
    onReward(currentReward, currentId);
    onUnlockNext(currentId);
    
    if (currentId === 'w4') {
      onCompleteTask();
      alert(`Fantastic! Master Task Completed. Earned ${currentReward} Coins.`);
    } else {
      alert(`Reward Received: ${currentReward} Coins! Next slot unlocked.`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface min-h-[500px] relative"
    >
      {showVideo && (
        <div className="absolute inset-0 z-50 bg-black flex flex-col items-center justify-center">
           <div className="w-full h-64 bg-slate-800 flex items-center justify-center relative overflow-hidden">
              <Play size={64} className="text-white/20 animate-pulse" />
              <div className="absolute bottom-4 left-4 right-4 h-1 bg-white/20 rounded-full">
                 <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 5, ease: "linear" }}
                    onAnimationComplete={handleCompleteAd}
                    className="h-full bg-emerald-500 rounded-full"
                 />
              </div>
           </div>
           <div className="p-8 text-center">
              <h4 className="text-white font-bold text-xl mb-2">Watching Ad...</h4>
              <p className="text-white/50 text-sm">Please wait for the video to complete to claim your reward.</p>
           </div>
           <button 
              onClick={() => setShowVideo(false)}
              className="mt-4 text-white/50 text-xs hover:text-white transition-colors"
           >
              Skip (No Reward)
           </button>
        </div>
      )}

      <div className="p-6 border-b border-slate-100 flex items-center gap-4">
        <button onClick={onBack} className="p-2 bg-slate-100 rounded-xl text-slate-600 hover:bg-emerald-100 hover:text-emerald-600 transition-colors">
          <ChevronLeft size={20} />
        </button>
        <div>
          <h3 className="text-xl font-bold text-slate-900">Watch Ad Video</h3>
          <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Unlock better rewards slot by slot</p>
        </div>
      </div>
      
      <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        {watchTasks.map(t => {
          const isUnlocked = unlockedSlots.includes(t.id);
          return (
            <div key={t.id} className={`p-5 border rounded-2xl flex items-center justify-between group transition-colors ${isUnlocked ? 'border-slate-200 hover:border-emerald-300' : 'border-slate-100 bg-slate-50/50'}`}>
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${isUnlocked ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-300'}`}>
                  <Play size={24} fill="currentColor" />
                </div>
                <div>
                  <p className={`font-bold ${isUnlocked ? 'text-slate-900' : 'text-slate-400'}`}>Ad Slot {t.id.replace('w', '')}</p>
                  <p className={`text-xs font-bold ${isUnlocked ? 'text-emerald-600' : 'text-slate-300'}`}>{t.reward} Coins Reward</p>
                </div>
              </div>
              <button 
                disabled={!isUnlocked || isWatching}
                onClick={() => handleWatch(t.id, t.reward)}
                className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all 
                  ${!isUnlocked 
                    ? 'bg-slate-100 text-slate-300 cursor-not-allowed' 
                    : isWatching 
                      ? 'bg-slate-200 text-slate-500 animate-pulse' 
                      : 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-95 shadow-sm shadow-emerald-100'}`}
              >
                {isWatching ? 'Loading...' : isUnlocked ? 'Watch Now' : 'Locked'}
              </button>
            </div>
          );
        })}
      </div>
      <div className="p-6 mt-auto">
         <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 italic">Network Status</p>
            <div className="flex items-center gap-2">
               <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
               <p className="text-xs font-bold text-slate-600">Ad Network Script Loaded</p>
            </div>
         </div>
      </div>
    </motion.div>
  );
}

function LuckySpin({ onBack, onReward }: { onBack: () => void, onReward: (n: number) => void }) {
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const slices = ["0", "1", "1.5", "0", "5", "0.2", "0", "2"];
  const colors = ["#f8fafc", "#10b981", "#3b82f6", "#f8fafc", "#f59e0b", "#6366f1", "#f8fafc", "#8b5cf6"];

  const handleSpin = () => {
    if (spinning) return;
    
    // Choose a random winning index
    const winIndex = Math.floor(Math.random() * slices.length);
    const winVal = parseFloat(slices[winIndex]);
    
    // Calculate rotation: 
    // 5 full spins (1800deg) + offset to align slice with pointer (pointer at top/middle)
    // Each slice is 45 degrees. Index 0 is at top center? 
    // SVG segments start at top (0) and go clockwise. 
    // To align index 'i' with the top pointer, we need to rotate by -(i * 45) degrees relative to initial.
    // However, the spin looks better with a large number of rotations added.
    const sliceAngle = 360 / slices.length;
    const finalRotation = rotation + 1800 + (360 - (winIndex * sliceAngle));
    
    setSpinning(true);
    setRotation(finalRotation);

    setTimeout(() => {
      setSpinning(false);
      if (winVal > 0) {
        onReward(winVal);
        alert(`Congratulations! You won ${winVal.toFixed(2)} Coins!`);
      } else {
        alert("Better luck next time!");
      }
    }, 4500); // Match rotation duration
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface min-h-[500px] flex flex-col"
    >
      <div className="p-6 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 bg-slate-100 rounded-xl text-slate-600">
            <ChevronLeft size={20} />
          </button>
          <h3 className="text-xl font-bold text-slate-900">Lucky Spin Wheel</h3>
        </div>
        <div className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-xs font-bold">1 SPIN COST: 0 Coins</div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-10">
        <div className="relative w-72 h-72 mb-10 shadow-3xl rounded-full">
          {/* Static Outer Ring */}
          <div className="absolute inset-0 border-[12px] border-slate-900 rounded-full bg-slate-900 shadow-inner z-0"></div>
          
          {/* Dots on outer ring */}
          {[...Array(12)].map((_, i) => (
            <div 
              key={i} 
              className="absolute w-2 h-2 bg-white rounded-full z-10"
              style={{
                top: '50%',
                left: '50%',
                transform: `rotate(${i * 30}deg) translateY(-138px) translateX(-50%)`
              }}
            ></div>
          ))}

          {/* Rotating Wheel */}
          <motion.div
            className="w-full h-full relative z-10"
            animate={{ 
              rotate: rotation,
              scale: spinning ? [1, 1.02, 1] : 1
            }}
            transition={{ 
              rotate: { duration: 4.5, ease: [0.34, 1.56, 0.64, 1] },
              scale: { duration: 0.5, repeat: spinning ? Infinity : 0 }
            }}
          >
            <svg viewBox="0 0 100 100" className="w-full h-full">
              {slices.map((slice, i) => (
                <g key={i} transform={`rotate(${(i * 360) / slices.length} 50 50)`}>
                  <path d="M 50 50 L 50 0 A 50 50 0 0 1 85.35 14.64 Z" fill={colors[i]} stroke="#000" strokeWidth="0.1" />
                  <text x="65" y="28" fill={colors[i] === '#f8fafc' ? '#64748b' : '#fff'} fontSize="3" fontWeight="bold" transform="rotate(70 65 28)">
                      {slice === "0" ? "MISS" : `${slice}₹`}
                    </text>
                </g>
              ))}
              <circle cx="50" cy="50" r="8" fill="#1e293b" />
              <circle cx="50" cy="50" r="4" fill="#10b981" />
            </svg>
          </motion.div>

          {/* Pointer */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 -mt-2 w-8 h-10 bg-emerald-500 rounded-sm z-30 flex items-center justify-center" style={{ clipPath: 'polygon(0% 0%, 100% 0%, 50% 100%)' }}>
            <div className="w-1 h-4 bg-white/30 rounded-full mb-2"></div>
          </div>
        </div>

        <button 
          onClick={handleSpin}
          disabled={spinning}
          className={`w-full max-w-xs py-4 rounded-2xl font-black text-lg transition-all shadow-xl active:scale-95
            ${spinning 
              ? 'bg-slate-200 text-slate-400 cursor-wait animate-pulse' 
              : 'bg-emerald-600 text-white hover:bg-emerald-700 hover:shadow-emerald-500/20'}`}
        >
          {spinning ? 'SPINNING...' : 'LUCKY SPIN!'}
        </button>
        
        <p className="mt-6 text-slate-400 text-[10px] font-bold uppercase tracking-widest text-center">
          Tap spin button to test your luck & earn rewards
        </p>
      </div>
    </motion.div>
  );
}

function HourlyBonus({ onBack, onReward }: { onBack: () => void, onReward: (n: number) => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface min-h-[500px] flex flex-col"
    >
      <div className="p-6 border-b border-slate-100 flex items-center gap-4">
        <button onClick={onBack} className="p-2 bg-slate-100 rounded-xl text-slate-600">
          <ChevronLeft size={20} />
        </button>
        <h3 className="text-xl font-bold text-slate-900">Hourly Bonus Reward</h3>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
        <div className="w-32 h-32 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mb-8 relative">
          <Timer size={64} className="animate-pulse" />
          <div className="absolute -top-2 -right-2 bg-rose-500 text-white text-xs font-bold px-2 py-1 rounded-full">READY</div>
        </div>
        <h2 className="text-3xl font-extrabold text-slate-900 mb-2">Claim 200 Coins Now!</h2>
        <p className="text-slate-500 max-max-xs mb-10 font-medium">You can claim this reward once every 60 minutes. Don't forget to come back!</p>
        
        <button 
          onClick={() => {
            onReward(200);
            alert("200 Coins claimed successfully!");
            onBack();
          }}
          className="w-full max-w-xs btn-primary bg-indigo-600 hover:bg-indigo-700 shadow-indigo-100"
        >
          CLAIM REWARD
        </button>
      </div>
    </motion.div>
  );
}

function WithdrawView({ onBack, coins, upiId, onUpdateUpi, onWithdraw }: { onBack: () => void, coins: number, upiId: string, onUpdateUpi: (id: string) => void, onWithdraw: (amount: number, cost: number) => Promise<void> }) {
  const [isEditingUpi, setIsEditingUpi] = useState(false);
  const [tempUpi, setTempUpi] = useState(upiId);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const options = [
    { amount: 10, coins: 150 },
    { amount: 20, coins: 300 },
    { amount: 25, coins: 400 },
    { amount: 50, coins: 800 },
    { amount: 100, coins: 1500 },
    { amount: 200, coins: 2500 },
  ];

  const handleWithdrawClick = async (amount: number, cost: number) => {
    if (isWithdrawing) return;
    setIsWithdrawing(true);
    try {
      await onWithdraw(amount, cost);
    } finally {
      setIsWithdrawing(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface flex flex-col"
    >
      <div className="p-6 border-b border-slate-100 bg-slate-900 text-white flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 bg-white/10 rounded-xl text-white hover:bg-white/20">
            <ChevronLeft size={20} />
          </button>
          <h3 className="text-xl font-bold">Withdraw Funds</h3>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase font-bold opacity-50 tracking-widest leading-none">Your Balance</p>
          <p className="text-lg font-black text-emerald-400">{coins.toFixed(2)} Coins</p>
        </div>
      </div>

      <div className="p-6">
        <div className="mb-6 bg-emerald-50 p-6 rounded-3xl border border-emerald-100 shadow-sm">
           <div className="flex items-center justify-between mb-4">
              <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest bg-white px-2 py-1 rounded-md shadow-sm">Payout Method</p>
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                 <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                 VERIFIED
              </div>
           </div>
           
           <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                 <div className="w-14 h-14 bg-white border border-slate-100 rounded-2xl flex items-center justify-center font-black text-slate-400 italic text-xl shadow-sm">UPI</div>
                 <div className="flex flex-col">
                    <p className="text-xs text-slate-500 font-bold uppercase tracking-tight mb-0.5">Linked Address</p>
                    {isEditingUpi ? (
                       <input 
                          type="text"
                          value={tempUpi}
                          onChange={(e) => setTempUpi(e.target.value)}
                          className="font-bold text-slate-800 bg-white border border-emerald-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 text-sm"
                          autoFocus
                       />
                    ) : (
                       <p className="font-extrabold text-slate-900 text-lg tracking-tight">{upiId}</p>
                    )}
                 </div>
              </div>
              
              {isEditingUpi ? (
                 <button 
                  onClick={() => {
                    onUpdateUpi(tempUpi);
                    setIsEditingUpi(false);
                  }}
                  className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest shadow-sm active:scale-95 transition-all"
                >
                  Save
                </button>
              ) : (
                 <button 
                  onClick={() => setIsEditingUpi(true)}
                  className="text-xs font-bold text-emerald-600 bg-white px-4 py-2 rounded-xl border border-emerald-100 hover:bg-emerald-100 transition-colors shadow-sm"
                >
                  CHANGE
                </button>
              )}
           </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {options.map((opt, i) => (
            <div key={i} className="bg-white rounded-2xl p-5 flex flex-col items-center gap-3 border border-slate-200 hover:border-emerald-500 transition-colors group">
              <div className="text-center">
                <p className="font-black text-slate-900 text-xl tracking-tight">{opt.amount} Coins</p>
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tight">{opt.coins} coins needed</p>
              </div>
              <button 
                onClick={() => handleWithdrawClick(opt.amount, opt.coins)}
                disabled={isWithdrawing || coins < opt.coins}
                className={`text-[11px] font-bold py-2 px-4 rounded-xl w-full active:scale-95 transition-all 
                  ${coins >= opt.coins 
                    ? 'bg-slate-900 text-white group-hover:bg-emerald-600' 
                    : 'bg-slate-100 text-slate-300 cursor-not-allowed'}`}
              >
                {isWithdrawing ? 'PROCESSING...' : coins >= opt.coins ? 'WITHDRAW' : 'LOCKED'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function ProfileView({ onBack, user, upiId, photoURL, onUpdateUpi, onUpdatePhoto }: { 
  onBack: () => void, 
  user: any, 
  upiId: string, 
  photoURL: string,
  onUpdateUpi: (id: string) => void,
  onUpdatePhoto: (url: string) => void
}) {
  const [newUpi, setNewUpi] = useState(upiId);
  const [isSaving, setIsSaving] = useState(false);
  const [isPhotoLoading, setIsPhotoLoading] = useState(false);

  useEffect(() => {
    setNewUpi(upiId);
  }, [upiId]);

  const handleSave = async () => {
    if (!newUpi.includes('@')) {
      alert("Invalid UPI ID format. Must include '@'");
      return;
    }
    setIsSaving(true);
    try {
      await onUpdateUpi(newUpi);
      alert("Settings Saved Successfully!");
    } catch (e) {
      alert("Failed to save settings.");
    } finally {
      setIsSaving(false);
    }
  };

  const generateAvatar = () => {
    const seed = Math.random().toString(36).substring(7);
    const newAvatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`;
    onUpdatePhoto(newAvatar);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 1024 * 500) { // 500KB limit for base64 storage
      alert("Image is too large. Please select an image under 500KB.");
      return;
    }

    setIsPhotoLoading(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      onUpdatePhoto(base64String);
      setIsPhotoLoading(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface min-h-[500px] flex flex-col"
    >
      <div className="p-6 border-b border-slate-100 flex items-center gap-4">
        <button onClick={onBack} className="p-2 bg-slate-100 rounded-xl text-slate-600">
          <ChevronLeft size={20} />
        </button>
        <h3 className="text-xl font-bold text-slate-900">Your Profile</h3>
      </div>
      
      <div className="p-6 flex-1 space-y-6">
        <div className="flex flex-col items-center text-center">
            <div className="relative group">
              <div className="w-28 h-28 bg-emerald-100 rounded-3xl flex items-center justify-center mb-4 border-4 border-white shadow-xl overflow-hidden relative">
                {isPhotoLoading && (
                  <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center z-10">
                    <RotateCw className="animate-spin text-emerald-600" />
                  </div>
                )}
                {photoURL ? (
                  <img src={photoURL} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <HandCoins size={48} className="text-emerald-600 opacity-20" />
                )}
              </div>
              <label className="absolute -bottom-1 -right-1 bg-emerald-600 text-white p-2 rounded-xl shadow-lg cursor-pointer hover:bg-emerald-700 transition-colors border-2 border-white">
                <Camera size={18} />
                <input type="file" accept="image/*" capture="user" className="hidden" onChange={handleFileUpload} />
              </label>
            </div>
            <h2 className="text-2xl font-black text-slate-900 mt-2">{user.displayName || "User"}</h2>
            <p className="text-sm text-slate-500 font-medium">{user.email}</p>
            
            <button 
              onClick={generateAvatar}
              className="mt-3 text-[10px] font-black text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full uppercase tracking-widest hover:bg-emerald-100 transition-colors border border-emerald-100"
            >
              Generate New Avatar
            </button>
        </div>

        <div className="grid grid-cols-1 gap-6">
           <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
             <div className="flex items-center gap-2 mb-4 text-slate-800">
                <Wallet size={18} className="text-emerald-600" />
                <h4 className="font-bold text-sm uppercase tracking-tight">Withdrawal Settings</h4>
             </div>
             
             <div className="space-y-4">
                <div className="space-y-1.5">
                   <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Your UPI ID</label>
                   <input 
                     type="text" 
                     value={newUpi}
                     onChange={(e) => setNewUpi(e.target.value)}
                     placeholder="example@okaxis"
                     className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-4 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm shadow-inner"
                   />
                </div>
                
                <button 
                  onClick={handleSave}
                  disabled={isSaving}
                  className="w-full bg-emerald-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-emerald-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  {isSaving ? <RotateCw className="w-5 h-5 animate-spin" /> : "SAVE CHANGES"}
                </button>
             </div>
           </div>

           <div className="bg-white p-6 rounded-3xl border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                 <div className="w-10 h-10 bg-rose-50 text-rose-500 rounded-xl flex items-center justify-center">
                    <RotateCw size={20} />
                 </div>
                 <div>
                    <p className="font-bold text-slate-900 text-sm">Account Session</p>
                    <p className="text-[10px] text-slate-500 font-medium tracking-tight">Reset app session</p>
                 </div>
              </div>
              <button 
                onClick={() => signOut(auth)}
                className="text-xs font-bold text-rose-500 bg-rose-50 px-4 py-2 rounded-xl hover:bg-rose-100 transition-colors"
              >
                 LOGOUT
              </button>
           </div>
        </div>
      </div>
    </motion.div>
  );
}

function DailyQuest({ onBack, onReward }: { onBack: () => void, onReward: (n: number) => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface min-h-[500px] flex flex-col"
    >
      <div className="p-6 border-b border-slate-100 flex items-center gap-4">
        <button onClick={onBack} className="p-2 bg-slate-100 rounded-xl text-slate-600">
          <ChevronLeft size={20} />
        </button>
        <h3 className="text-xl font-bold text-slate-900">Daily Quest</h3>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
        <div className="w-24 h-24 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center mb-6 shadow-sm">
          <Gift size={48} />
        </div>
        <h2 className="text-2xl font-black text-slate-900 mb-2">Claim Daily Treasure</h2>
        <p className="text-slate-500 mb-8 max-w-xs">Complete your daily check-in to boost your coin balance.</p>
        <button 
          onClick={() => { onReward(5); alert("5 Coins added to your balance!"); onBack(); }}
          className="w-full max-w-xs bg-purple-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-purple-200 active:scale-95 transition-all"
        >
          COLLECT 5 COINS
        </button>
      </div>
    </motion.div>
  );
}

function Quizzes({ onBack, onReward }: { onBack: () => void, onReward: (n: number) => void }) {
  const [step, setStep] = useState(0);
  const quiz = [
    { q: "Which state is known as the 'Land of 5 Rivers'?", a: ["Punjab", "Bihar", "Goa"], c: 0 },
    { q: "What is the capital of India?", a: ["Mumbai", "Delhi", "Kolkata"], c: 1 }
  ];

  const handleAnswer = (idx: number) => {
    if (idx === quiz[step].c) {
      if (step < quiz.length - 1) {
        setStep(step + 1);
      } else {
        onReward(10);
        alert("Correct! You won 10 Coins.");
        onBack();
      }
    } else {
      alert("Wrong answer! Redirecting to home.");
      onBack();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface min-h-[500px] flex flex-col"
    >
      <div className="p-6 border-b border-slate-100 flex items-center gap-4">
        <button onClick={onBack} className="p-2 bg-slate-100 rounded-xl text-slate-600">
          <ChevronLeft size={20} />
        </button>
        <h3 className="text-xl font-bold text-slate-900">Brain Quiz</h3>
      </div>
      <div className="p-8 flex-1 flex flex-col">
        <div className="mb-8">
           <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-1 rounded mb-4 inline-block tracking-widest uppercase">Question {step + 1}/{quiz.length}</span>
           <h2 className="text-xl font-extrabold text-slate-900">{quiz[step].q}</h2>
        </div>
        <div className="space-y-3">
           {quiz[step].a.map((ans, i) => (
             <button 
                key={i}
                onClick={() => handleAnswer(i)}
                className="w-full text-left p-5 bg-white border border-slate-200 rounded-2xl font-bold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50 transition-all flex items-center justify-between group shadow-sm"
             >
                {ans}
                <ArrowRight size={18} className="text-slate-300 group-hover:text-emerald-500 transition-colors" />
             </button>
           ))}
        </div>
      </div>
    </motion.div>
  );
}

function AdminPanel({ onBack, requests, updateRequestStatus, adminEmail }: { 
  onBack: () => void, 
  requests: WithdrawalRequest[], 
  updateRequestStatus: (id: string, status: 'APPROVED' | 'REJECTED') => void,
  adminEmail: string
}) {
  const [searchEmail, setSearchEmail] = useState('');
  const [targetUser, setTargetUser] = useState<any>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [newCoins, setNewCoins] = useState('');
  const [newName, setNewName] = useState('');

  const handleSearchUser = async () => {
    const emailToSearch = searchEmail.trim().toLowerCase();
    if (!emailToSearch) return;
    setIsSearching(true);
    setTargetUser(null);
    try {
      const q = query(collection(db, 'users'), where('email', '==', emailToSearch), limit(1));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const userData = snapshot.docs[0].data();
        setTargetUser({ id: snapshot.docs[0].id, ...userData });
        setNewCoins(userData.coins.toString());
        setNewName(userData.displayName || '');
      } else {
        alert("User not found!");
      }
    } catch (e) {
      console.error(e);
      alert("Error searching user.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleUpdateTargetUser = async () => {
    if (!targetUser) return;
    try {
      const userRef = doc(db, 'users', targetUser.id);
      await updateDoc(userRef, {
        coins: parseFloat(newCoins),
        displayName: newName
      });
      alert("User updated successfully!");
      setTargetUser({ ...targetUser, coins: parseFloat(newCoins), displayName: newName });
    } catch (e) {
      alert("Error updating user.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="view-surface flex flex-col min-h-[600px]"
    >
      <div className="p-6 border-b border-slate-100 bg-emerald-600 text-white flex items-center gap-4">
        <button onClick={onBack} className="p-2 bg-white/10 rounded-xl text-white hover:bg-white/20 transition-colors">
          <ChevronLeft size={20} />
        </button>
        <h3 className="text-xl font-bold">Admin Management Console</h3>
      </div>

      <div className="p-6 space-y-8">
        {/* User Search & Management */}
        <div className="space-y-4">
           <div className="flex items-center gap-2 text-slate-800">
             <Trophy size={20} className="text-emerald-600" />
             <h4 className="font-bold">User Management (Search by Email)</h4>
           </div>
           
           <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200 space-y-4 shadow-sm">
              <div className="flex gap-2">
                 <input 
                   type="email" 
                   value={searchEmail}
                   onChange={(e) => setSearchEmail(e.target.value)}
                   placeholder="user@example.com"
                   className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2 font-bold text-slate-900 focus:outline-none focus:border-emerald-500 transition-all text-sm"
                 />
                 <button 
                  onClick={handleSearchUser}
                  disabled={isSearching}
                  className="bg-emerald-600 text-white px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-widest active:scale-95 transition-transform flex items-center gap-2"
                 >
                   {isSearching ? <RotateCw className="w-4 h-4 animate-spin" /> : "SEARCH"}
                 </button>
              </div>

              {targetUser && (
                <div className="mt-6 pt-6 border-t border-slate-200 space-y-6 animate-in fade-in slide-in-from-top-2">
                   <div className="flex items-center gap-4 bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100">
                      <div className="w-12 h-12 bg-white rounded-xl overflow-hidden border border-emerald-100 flex items-center justify-center shadow-sm">
                        {targetUser.photoURL ? (
                          <img src={targetUser.photoURL} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <HandCoins className="text-emerald-300 w-6 h-6" />
                        )}
                      </div>
                      <div>
                        <p className="font-black text-slate-900 leading-none">{targetUser.displayName}</p>
                        <p className="text-[10px] text-slate-500 font-bold mt-1">{targetUser.email}</p>
                      </div>
                      <div className="ml-auto text-right">
                        <p className="text-[10px] uppercase font-black text-emerald-600 tracking-wider">Current Balance</p>
                        <p className="text-sm font-black text-slate-900">{targetUser.coins.toFixed(2)}</p>
                      </div>
                   </div>

                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Modify Display Name</label>
                         <input 
                           type="text" 
                           value={newName}
                           onChange={(e) => setNewName(e.target.value)}
                           className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-3 font-bold text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                         />
                      </div>
                      <div className="space-y-1.5">
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">Set New Coin Balance</label>
                         <input 
                           type="number" 
                           value={newCoins}
                           onChange={(e) => setNewCoins(e.target.value)}
                           className="w-full bg-white border border-slate-200 rounded-2xl px-5 py-3 font-bold text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                         />
                      </div>
                   </div>
                   <button 
                    onClick={handleUpdateTargetUser}
                    className="w-full bg-slate-900 text-white py-4 rounded-2xl text-xs font-bold uppercase tracking-widest hover:bg-emerald-600 active:scale-95 transition-all shadow-lg shadow-slate-200"
                   >
                     SAVE USER UPDATES
                   </button>
                </div>
              )}
           </div>
        </div>

        {/* Withdrawal Tracking Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-800">
              <Wallet size={20} className="text-emerald-600" />
              <h4 className="font-bold">Pending Withdrawal Requests</h4>
            </div>
            <span className="text-[10px] font-black bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full uppercase tracking-widest">
              {requests.filter(r => r.status === 'PENDING').length} New
            </span>
          </div>
          
          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
             <div className="overflow-x-auto">
               <table className="w-full text-left border-collapse">
                 <thead>
                   <tr className="bg-slate-50 border-b border-slate-100">
                     <th className="p-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">User Details</th>
                     <th className="p-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">Amount</th>
                     <th className="p-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">Action</th>
                   </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-100">
                   {requests.map((req) => (
                     <tr key={req.id} className="hover:bg-slate-50 transition-colors">
                       <td className="p-4">
                         <div className="flex flex-col">
                           <span className="font-bold text-slate-900 text-sm">{req.userName}</span>
                           <span className="text-[10px] items-center gap-1 flex text-slate-500 font-mono">
                             <Key size={12} className="opacity-50" /> {req.upiId}
                           </span>
                           <span className="text-[9px] text-slate-400 mt-0.5">{req.date}</span>
                         </div>
                       </td>
                       <td className="p-4 text-center">
                         <span className="font-black text-slate-900">{req.amount} Coins</span>
                       </td>
                       <td className="p-4">
                          {req.status === 'PENDING' ? (
                            <div className="flex gap-2 justify-center">
                              <button 
                                onClick={() => updateRequestStatus(req.id, 'APPROVED')}
                                className="bg-emerald-600 text-white w-8 h-8 rounded-lg flex items-center justify-center hover:bg-emerald-700 active:scale-90 transition-all shadow-sm shadow-emerald-200"
                              >
                                <Play size={16} fill="currentColor" />
                              </button>
                              <button 
                                onClick={() => updateRequestStatus(req.id, 'REJECTED')}
                                className="bg-rose-500 text-white w-8 h-8 rounded-lg flex items-center justify-center hover:bg-rose-600 active:scale-90 transition-all shadow-sm shadow-rose-200"
                              >
                                <ChevronLeft size={16} className="rotate-45" />
                              </button>
                            </div>
                          ) : (
                            <div className="text-center">
                               <span className={`text-[10px] font-bold px-2 py-1 rounded-md uppercase tracking-wider ${req.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                                  {req.status}
                               </span>
                            </div>
                          )}
                       </td>
                     </tr>
                   ))}
                 </tbody>
               </table>
             </div>
             {requests.length === 0 && (
               <div className="p-10 text-center">
                 <p className="text-slate-400 text-sm font-medium italic">No withdrawal requests found</p>
               </div>
             )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2 text-slate-800">
            <Settings size={20} className="text-emerald-600" />
            <h4 className="font-bold">System Configuration</h4>
          </div>
          
          <div className="grid grid-cols-1 gap-3">
             <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between group hover:border-emerald-200 transition-colors">
                <div>
                  <p className="font-bold text-slate-900 text-sm">Double Reward Mode</p>
                  <p className="text-[10px] text-slate-500 font-medium">Earn 2x coins on all activities</p>
                </div>
                <div className="w-10 h-6 bg-slate-200 rounded-full relative cursor-not-allowed">
                  <div className="absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow-sm"></div>
                </div>
             </div>

             <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between group hover:border-emerald-200 transition-colors">
                <div>
                  <p className="font-bold text-slate-900 text-sm">Instant Approval</p>
                  <p className="text-[10px] text-slate-500 font-medium">Bypass manual review for all payouts</p>
                </div>
                <div className="w-10 h-6 bg-emerald-500 rounded-full relative cursor-not-allowed shadow-inner shadow-emerald-600/20">
                  <div className="absolute top-1 right-1 w-4 h-4 bg-white rounded-full shadow-md"></div>
                </div>
             </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100">
           <p className="text-center text-[10px] text-slate-400 font-bold uppercase tracking-tighter">Authorized Admin: {adminEmail}</p>
        </div>
      </div>
    </motion.div>
  );
}
