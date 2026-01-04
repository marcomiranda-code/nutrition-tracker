import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { motion, AnimatePresence } from 'framer-motion';

// Initialize Supabase client
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// Empty day template
const emptyDay = {
  supplements: { vitaminaD: false, dinafort: false, omega3: false, creatina: false },
  meals: {
    desayuno: { completed: false, option: '' },
    snackAM: { completed: false, skipped: false },
    comida: { completed: false },
    snack4pm: { completed: false },
    snack7pm: { completed: false },
    cena: { completed: false }
  },
  hydration: false,
  notes: ''
};

// Meal plan details
const mealPlanDetails = {
  desayuno: {
    title: 'Desayuno',
    options: [
      { name: 'Huevos Revueltos', items: ['Verduras picadas', '2 tortillas de maíz', '2 huevos + 1 clara + ¼ taza machaca', '¼ aguacate', '½ taza frijoles'] },
      { name: 'Avocado Toast', items: ['Arúgula + limón y sal', '1 pan de masa madre', '3 huevos o 100g salmón', '¼ aguacate', '½ taza frijoles'] },
      { name: 'Chilaquiles Healthy', items: ['Salsa verde o roja', '30 totopos Susalia', '100g pollo deshebrado', '¼ aguacate', '½ taza frijoles'] }
    ],
    extra: '+ 1 cappuccino con leche light'
  },
  snackAM: {
    title: 'Snack AM',
    options: [
      { name: 'Opción A', items: ['Yogurt Chobani Complete 20g', '1 fruta'] },
      { name: 'Opción B', items: ['Yogurt FAGE 0% o 5%', '1 fruta'] }
    ]
  },
  comida: {
    title: 'Comida 3:00pm',
    sections: [
      { name: 'Verduras', items: ['Base de hoja verde', 'Verduras de colores'] },
      { name: 'Grasas (2)', items: ['10 almendras', '6 aceitunas', '1 cda aderezo', '1 cda aceite oliva', '¼ aguacate', '1 cda semillas'] },
      { name: 'Proteína', items: ['180-200g pescado/pollo/carne', '4 huevos cocidos'] },
      { name: 'Cereal', items: ['2 tostadas', '2 tortillas', '2 paq Salmas'] }
    ]
  },
  snack4pm: { title: 'Snack 4:00pm', items: ['Cappuccino con leche deslactosada light'] },
  snack7pm: { title: 'Pre-entreno 7:00pm', items: ['Susalias Enchiladas', 'Zanahoria + pepino', 'Limón y salsa inglesa'] },
  cena: {
    title: 'Cena 10:00pm',
    sections: [
      { name: 'Verduras', items: ['Sopa/crema de verduras', '2 tazas ensalada'] },
      { name: 'Grasa (1)', items: ['1 cda aderezo', '1 cda aceite oliva', '¼ aguacate'] },
      { name: 'Cereal', items: ['½ taza arroz/quinoa', '½ taza pasta', '1 papa/camote', '2 tortillas'] },
      { name: 'Proteína', items: ['150g pescado/pollo/carne'] }
    ]
  }
};

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date().toISOString().split('T')[0]);
  const [dayData, setDayData] = useState(emptyDay);
  const [saving, setSaving] = useState(false);
  const [streak, setStreak] = useState(0);
  const [showPlan, setShowPlan] = useState(false);
  const [expandedMeal, setExpandedMeal] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const isToday = currentDate === new Date().toISOString().split('T')[0];

  // Check auth state on mount
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Load day data when date or user changes
  useEffect(() => {
    if (user) {
      loadDay(currentDate);
      calculateStreak();
    }
  }, [currentDate, user]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setAuthError('Revisa tu correo para confirmar tu cuenta');
      }
    } catch (error) {
      setAuthError(error.message);
    }
    setAuthLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const loadDay = async (date) => {
    const { data, error } = await supabase
      .from('nutrition_days')
      .select('*')
      .eq('user_id', user.id)
      .eq('date', date)
      .single();

    if (data) {
      setDayData({
        supplements: data.supplements || emptyDay.supplements,
        meals: data.meals || emptyDay.meals,
        hydration: data.hydration || false,
        notes: data.notes || ''
      });
    } else {
      setDayData(emptyDay);
    }
  };

  const saveDay = async (data) => {
    setSaving(true);
    const { error } = await supabase
      .from('nutrition_days')
      .upsert({
        user_id: user.id,
        date: currentDate,
        supplements: data.supplements,
        meals: data.meals,
        hydration: data.hydration,
        notes: data.notes,
        progress: calculateProgress(data)
      }, { onConflict: 'user_id,date' });

    if (!error) {
      calculateStreak();
    }
    setSaving(false);
  };

  const calculateProgress = (data) => {
    const completedSupplements = Object.values(data.supplements).filter(Boolean).length;
    const completedMeals = Object.values(data.meals).filter(m => m.completed || m.skipped).length;
    const total = 4 + 6 + 1; // 4 supplements + 6 meals + hydration
    const completed = completedSupplements + completedMeals + (data.hydration ? 1 : 0);
    return Math.round((completed / total) * 100);
  };

  const calculateStreak = async () => {
    const { data } = await supabase
      .from('nutrition_days')
      .select('date, progress')
      .eq('user_id', user.id)
      .gte('progress', 80)
      .order('date', { ascending: false })
      .limit(365);

    if (!data || data.length === 0) {
      setStreak(0);
      return;
    }

    let streakCount = 0;
    const today = new Date();
    
    for (let i = 0; i < 365; i++) {
      const checkDate = new Date(today);
      checkDate.setDate(checkDate.getDate() - i);
      const dateStr = checkDate.toISOString().split('T')[0];
      
      const dayRecord = data.find(d => d.date === dateStr);
      if (dayRecord && dayRecord.progress >= 80) {
        streakCount++;
      } else if (i > 0) {
        break;
      }
    }
    setStreak(streakCount);
  };

  const updateAndSave = (newData) => {
    setDayData(newData);
    saveDay(newData);
  };

  const toggleSupplement = (key) => {
    const newData = {
      ...dayData,
      supplements: { ...dayData.supplements, [key]: !dayData.supplements[key] }
    };
    updateAndSave(newData);
  };

  const toggleMeal = (key) => {
    const newData = {
      ...dayData,
      meals: { ...dayData.meals, [key]: { ...dayData.meals[key], completed: !dayData.meals[key].completed } }
    };
    updateAndSave(newData);
  };

  const setDesayunoOption = (option) => {
    const newData = {
      ...dayData,
      meals: { ...dayData.meals, desayuno: { ...dayData.meals.desayuno, option, completed: true } }
    };
    updateAndSave(newData);
  };

  const toggleSnackSkipped = () => {
    const newData = {
      ...dayData,
      meals: { ...dayData.meals, snackAM: { ...dayData.meals.snackAM, skipped: !dayData.meals.snackAM.skipped, completed: false } }
    };
    updateAndSave(newData);
  };

  const toggleHydration = () => {
    const newData = { ...dayData, hydration: !dayData.hydration };
    updateAndSave(newData);
  };

  const updateNotes = (notes) => setDayData({ ...dayData, notes });
  const saveNotes = () => saveDay(dayData);

  const changeDate = (days) => {
    const date = new Date(currentDate + 'T12:00:00');
    date.setDate(date.getDate() + days);
    const newDate = date.toISOString().split('T')[0];
    const today = new Date().toISOString().split('T')[0];
    if (newDate <= today) setCurrentDate(newDate);
  };

  const formatDisplayDate = (dateStr) => {
    const date = new Date(dateStr + 'T12:00:00');
    return date.toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  const progress = calculateProgress(dayData);
  const completedSupplements = Object.values(dayData.supplements).filter(Boolean).length;
  const completedMeals = Object.values(dayData.meals).filter(m => m.completed || m.skipped).length;

  // Auth Screen
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="text-center mb-8">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", bounce: 0.5 }}
              className="text-6xl mb-4"
            >
              🥗
            </motion.div>
            <h1 className="text-3xl font-bold text-white mb-2" style={{ fontFamily: 'Outfit, sans-serif' }}>
              Mi Plan Nutricional
            </h1>
            <p className="text-emerald-400/80">Bea Boullosa Nutrición Deportiva</p>
          </div>

          <div className="bg-slate-800/50 backdrop-blur-xl rounded-3xl p-8 border border-slate-700/50 shadow-2xl">
            <div className="flex mb-6 bg-slate-900/50 rounded-xl p-1">
              <button
                onClick={() => setAuthMode('login')}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                  authMode === 'login' ? 'bg-emerald-500 text-white' : 'text-slate-400'
                }`}
              >
                Iniciar Sesión
              </button>
              <button
                onClick={() => setAuthMode('signup')}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                  authMode === 'signup' ? 'bg-emerald-500 text-white' : 'text-slate-400'
                }`}
              >
                Registrarse
              </button>
            </div>

            <form onSubmit={handleAuth} className="space-y-4">
              <div>
                <input
                  type="email"
                  placeholder="correo@ejemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                  required
                />
              </div>
              <div>
                <input
                  type="password"
                  placeholder="Contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                  required
                />
              </div>

              {authError && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className={`text-sm text-center ${authError.includes('Revisa') ? 'text-emerald-400' : 'text-red-400'}`}
                >
                  {authError}
                </motion.p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-teal-600 transition-all disabled:opacity-50"
              >
                {authLoading ? 'Cargando...' : authMode === 'login' ? 'Entrar' : 'Crear Cuenta'}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    );
  }

  // Main App
  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 p-4 pb-24">
      <div className="max-w-lg mx-auto">
        
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-slate-800/40 backdrop-blur-xl rounded-3xl p-6 mb-4 border border-slate-700/30"
        >
          <div className="flex items-center justify-between mb-4">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => changeDate(-1)}
              className="w-11 h-11 rounded-full bg-slate-700/50 text-emerald-400 flex items-center justify-center hover:bg-slate-600/50 transition-colors text-xl"
            >
              ‹
            </motion.button>
            <div className="text-center flex-1 px-2">
              <h1 className="text-lg font-semibold text-white capitalize" style={{ fontFamily: 'Outfit, sans-serif' }}>
                {formatDisplayDate(currentDate)}
              </h1>
              {!isToday && <span className="text-xs text-emerald-400/60">Historial</span>}
            </div>
            <motion.button
              whileHover={{ scale: isToday ? 1 : 1.1 }}
              whileTap={{ scale: isToday ? 1 : 0.9 }}
              onClick={() => changeDate(1)}
              disabled={isToday}
              className={`w-11 h-11 rounded-full flex items-center justify-center text-xl transition-colors ${
                isToday ? 'bg-slate-800/30 text-slate-600 cursor-not-allowed' : 'bg-slate-700/50 text-emerald-400 hover:bg-slate-600/50'
              }`}
            >
              ›
            </motion.button>
          </div>

          {/* Streak */}
          <AnimatePresence>
            {streak > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-gradient-to-r from-orange-500/20 to-amber-500/20 rounded-2xl p-3 mb-4 flex items-center justify-center gap-2 border border-orange-500/30"
              >
                <span className="text-2xl">🔥</span>
                <span className="font-bold text-orange-300">{streak} día{streak > 1 ? 's' : ''} de racha</span>
                <span className="text-xs text-orange-400/60">(≥80%)</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Progress */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-slate-400">Progreso</span>
              <div className="flex items-center gap-2">
                {saving && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-xs text-emerald-400/60"
                  >
                    Guardando...
                  </motion.span>
                )}
                <span className="font-semibold text-emerald-400">{progress}%</span>
              </div>
            </div>
            <div className="w-full bg-slate-700/50 rounded-full h-3 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className={`h-3 rounded-full ${
                  progress >= 80 ? 'bg-gradient-to-r from-emerald-400 to-teal-400' : 'bg-gradient-to-r from-violet-500 to-fuchsia-500'
                }`}
              />
            </div>
          </div>
        </motion.div>

        {/* Supplements */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-slate-800/40 backdrop-blur-xl rounded-3xl p-6 mb-4 border border-slate-700/30"
        >
          <div className="flex items-center gap-3 mb-4">
            <span className="text-2xl">💊</span>
            <h2 className="text-lg font-semibold text-white" style={{ fontFamily: 'Outfit, sans-serif' }}>Suplementos</h2>
            <span className="ml-auto text-sm text-emerald-400 font-medium">{completedSupplements}/4</span>
          </div>

          <div className="space-y-2">
            {[
              { key: 'vitaminaD', label: 'Vitamina D + K', sub: '1 gotero Matter' },
              { key: 'dinafort', label: 'Dinafort', sub: '1 pastilla' },
              { key: 'omega3', label: 'Omega 3', sub: 'Diario' },
              { key: 'creatina', label: 'Creatina', sub: '5g' }
            ].map(({ key, label, sub }) => (
              <motion.button
                key={key}
                whileTap={{ scale: 0.98 }}
                onClick={() => toggleSupplement(key)}
                className={`w-full flex items-center gap-3 p-4 rounded-2xl transition-all ${
                  dayData.supplements[key]
                    ? 'bg-emerald-500/20 border-2 border-emerald-500/50'
                    : 'bg-slate-700/30 border-2 border-transparent hover:border-slate-600'
                }`}
              >
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-sm ${
                  dayData.supplements[key] ? 'bg-emerald-500 text-white' : 'bg-slate-600'
                }`}>
                  {dayData.supplements[key] && '✓'}
                </div>
                <div className="text-left">
                  <p className={`font-medium ${dayData.supplements[key] ? 'text-emerald-300' : 'text-white'}`}>{label}</p>
                  <p className="text-xs text-slate-500">{sub}</p>
                </div>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* Meals */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-slate-800/40 backdrop-blur-xl rounded-3xl p-6 mb-4 border border-slate-700/30"
        >
          <div className="flex items-center gap-3 mb-4">
            <span className="text-2xl">🍽️</span>
            <h2 className="text-lg font-semibold text-white" style={{ fontFamily: 'Outfit, sans-serif' }}>Comidas</h2>
            <span className="ml-auto text-sm text-emerald-400 font-medium">{completedMeals}/6</span>
          </div>

          {/* Breakfast */}
          <div className="mb-3 p-4 bg-slate-700/30 rounded-2xl">
            <div className="flex items-center justify-between mb-3">
              <p className="font-medium text-white">Desayuno + Cappuccino</p>
              <button
                onClick={() => setExpandedMeal(expandedMeal === 'desayuno' ? null : 'desayuno')}
                className="text-xs text-emerald-400 hover:text-emerald-300"
              >
                {expandedMeal === 'desayuno' ? 'Ocultar' : 'Ver plan'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'huevos', label: 'Huevos' },
                { id: 'avocado', label: 'Avocado' },
                { id: 'chilaquiles', label: 'Chilaquiles' }
              ].map(opt => (
                <motion.button
                  key={opt.id}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setDesayunoOption(opt.id)}
                  className={`p-2 text-xs rounded-xl transition-all ${
                    dayData.meals.desayuno.option === opt.id
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-600/50 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  {opt.label}
                </motion.button>
              ))}
            </div>
            <AnimatePresence>
              {expandedMeal === 'desayuno' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3 pt-3 border-t border-slate-600 text-xs text-slate-400 space-y-2"
                >
                  {mealPlanDetails.desayuno.options.map((opt, i) => (
                    <div key={i}>
                      <p className="font-semibold text-emerald-400">{opt.name}:</p>
                      <p>{opt.items.join(' • ')}</p>
                    </div>
                  ))}
                  <p className="text-emerald-400 font-medium">{mealPlanDetails.desayuno.extra}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Snack AM */}
          <div className="mb-3 p-4 bg-amber-500/10 rounded-2xl border border-amber-500/20">
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="font-medium text-white">Snack AM</p>
                <p className="text-xs text-slate-500">Solo si hay hambre</p>
              </div>
              <button
                onClick={() => setExpandedMeal(expandedMeal === 'snackAM' ? null : 'snackAM')}
                className="text-xs text-emerald-400 hover:text-emerald-300"
              >
                {expandedMeal === 'snackAM' ? 'Ocultar' : 'Ver plan'}
              </button>
            </div>
            <div className="flex gap-2">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => toggleMeal('snackAM')}
                className={`flex-1 px-3 py-2 text-xs rounded-xl transition-all ${
                  dayData.meals.snackAM.completed ? 'bg-emerald-500 text-white' : 'bg-slate-700/50 text-slate-300'
                }`}
              >
                ✓ Lo tomé
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={toggleSnackSkipped}
                className={`flex-1 px-3 py-2 text-xs rounded-xl transition-all ${
                  dayData.meals.snackAM.skipped ? 'bg-sky-500 text-white' : 'bg-slate-700/50 text-slate-300'
                }`}
              >
                Sin hambre
              </motion.button>
            </div>
            <AnimatePresence>
              {expandedMeal === 'snackAM' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3 pt-3 border-t border-amber-500/30 text-xs text-slate-400 space-y-2"
                >
                  {mealPlanDetails.snackAM.options.map((opt, i) => (
                    <div key={i}>
                      <p className="font-semibold text-emerald-400">{opt.name}:</p>
                      <p>{opt.items.join(' • ')}</p>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Other meals */}
          {[
            { key: 'comida', label: 'Comida', time: '3:00 pm' },
            { key: 'snack4pm', label: 'Snack', time: '4:00 pm' },
            { key: 'snack7pm', label: 'Pre-entreno', time: '7:00 pm' },
            { key: 'cena', label: 'Cena', time: '10:00 pm' }
          ].map(({ key, label, time }) => (
            <div key={key} className="mb-2">
              <motion.div
                whileTap={{ scale: 0.98 }}
                className={`flex items-center gap-3 p-4 rounded-2xl transition-all ${
                  dayData.meals[key].completed
                    ? 'bg-emerald-500/20 border-2 border-emerald-500/50'
                    : 'bg-slate-700/30 border-2 border-transparent'
                }`}
              >
                <button
                  onClick={() => toggleMeal(key)}
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-sm flex-shrink-0 ${
                    dayData.meals[key].completed ? 'bg-emerald-500 text-white' : 'bg-slate-600 hover:bg-slate-500'
                  }`}
                >
                  {dayData.meals[key].completed && '✓'}
                </button>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className={`font-medium ${dayData.meals[key].completed ? 'text-emerald-300' : 'text-white'}`}>{label}</p>
                    <span className="text-xs text-emerald-500/60">{time}</span>
                  </div>
                </div>
                <button
                  onClick={() => setExpandedMeal(expandedMeal === key ? null : key)}
                  className="text-xs text-emerald-400 hover:text-emerald-300"
                >
                  {expandedMeal === key ? 'Ocultar' : 'Ver plan'}
                </button>
              </motion.div>
              <AnimatePresence>
                {expandedMeal === key && mealPlanDetails[key] && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mx-3 p-3 bg-slate-700/30 rounded-b-2xl text-xs text-slate-400 space-y-2 border-x-2 border-b-2 border-slate-600/30"
                  >
                    {mealPlanDetails[key].sections ? (
                      mealPlanDetails[key].sections.map((section, i) => (
                        <div key={i}>
                          <p className="font-semibold text-emerald-400">{section.name}:</p>
                          <p>{section.items.join(' • ')}</p>
                        </div>
                      ))
                    ) : (
                      <p>{mealPlanDetails[key].items.join(' • ')}</p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </motion.div>

        {/* Hydration */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-800/40 backdrop-blur-xl rounded-3xl p-6 mb-4 border border-slate-700/30"
        >
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={toggleHydration}
            className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all ${
              dayData.hydration
                ? 'bg-sky-500/20 border-2 border-sky-500/50'
                : 'bg-slate-700/30 border-2 border-transparent hover:border-slate-600'
            }`}
          >
            <span className="text-3xl">💧</span>
            <div className="text-left flex-1">
              <p className={`font-medium ${dayData.hydration ? 'text-sky-300' : 'text-white'}`}>Hidratación Entreno</p>
              <p className="text-xs text-slate-500">750ml + electrolitos sin azúcar</p>
            </div>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
              dayData.hydration ? 'bg-sky-500 text-white' : 'bg-slate-600'
            }`}>
              {dayData.hydration && '✓'}
            </div>
          </motion.button>
        </motion.div>

        {/* Notes */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-slate-800/40 backdrop-blur-xl rounded-3xl p-6 mb-4 border border-slate-700/30"
        >
          <div className="flex items-center gap-3 mb-3">
            <span className="text-2xl">📝</span>
            <h2 className="text-lg font-semibold text-white" style={{ fontFamily: 'Outfit, sans-serif' }}>Notas</h2>
          </div>
          <textarea
            value={dayData.notes}
            onChange={(e) => updateNotes(e.target.value)}
            onBlur={saveNotes}
            placeholder="Energía, hambre, cómo te sentiste..."
            className="w-full p-4 bg-slate-700/30 border border-slate-600/50 rounded-2xl text-white placeholder-slate-500 text-sm resize-none focus:outline-none focus:border-emerald-500/50 transition-colors"
            rows={3}
          />
        </motion.div>

        {/* Full Plan */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-slate-800/40 backdrop-blur-xl rounded-3xl mb-4 border border-slate-700/30 overflow-hidden"
        >
          <button
            onClick={() => setShowPlan(!showPlan)}
            className="w-full p-5 flex items-center justify-between hover:bg-slate-700/20 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">📋</span>
              <span className="font-semibold text-white" style={{ fontFamily: 'Outfit, sans-serif' }}>Ver Plan Completo</span>
            </div>
            <motion.span
              animate={{ rotate: showPlan ? 180 : 0 }}
              className="text-emerald-400"
            >
              ▼
            </motion.span>
          </button>

          <AnimatePresence>
            {showPlan && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="px-6 pb-6 text-sm text-slate-400 space-y-4 border-t border-slate-700/50 pt-4"
              >
                <div>
                  <h3 className="font-bold text-emerald-400 mb-2">💊 Suplementos</h3>
                  <p className="text-xs">• Demus: 1/mes x 3 meses • Vit D+K: 1 gotero • Dinafort: 1 pastilla • Omega 3 • Creatina: 5g</p>
                </div>

                <div>
                  <h3 className="font-bold text-emerald-400 mb-2">🍳 Desayuno</h3>
                  <div className="text-xs space-y-1">
                    {mealPlanDetails.desayuno.options.map((opt, i) => (
                      <p key={i}><span className="text-white">{opt.name}:</span> {opt.items.join(', ')}</p>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-emerald-400 mb-2">🥗 Comida 3pm</h3>
                  <div className="text-xs space-y-1">
                    {mealPlanDetails.comida.sections.map((s, i) => (
                      <p key={i}><span className="text-white">{s.name}:</span> {s.items.join(', ')}</p>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-emerald-400 mb-2">🍽️ Cena 10pm</h3>
                  <div className="text-xs space-y-1">
                    {mealPlanDetails.cena.sections.map((s, i) => (
                      <p key={i}><span className="text-white">{s.name}:</span> {s.items.join(', ')}</p>
                    ))}
                  </div>
                </div>

                <div className="bg-sky-500/10 p-3 rounded-xl border border-sky-500/20">
                  <p className="text-xs text-sky-300">💧 Entreno: 750ml agua + electrolitos sin azúcar</p>
                </div>

                <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-700/50">
                  Bea Boullosa Nutrición Deportiva<br/>
                  WA: +52 55 3409 2781
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Footer */}
        <div className="text-center mb-4">
          <p className="text-emerald-400/60 text-sm">Objetivo: Composición corporal 💪</p>
        </div>

        {/* Logout */}
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={handleLogout}
          className="w-full py-3 text-slate-500 text-sm hover:text-slate-400 transition-colors"
        >
          Cerrar sesión
        </motion.button>
      </div>
    </div>
  );
}

export default App;
