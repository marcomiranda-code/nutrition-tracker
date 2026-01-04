-- =============================================
-- NUTRITION TRACKER - Supabase Database Schema
-- =============================================
-- Run this SQL in your Supabase SQL Editor
-- https://supabase.com/dashboard/project/_/sql

-- Enable UUID extension (usually already enabled)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================
-- TABLE: nutrition_days
-- Stores daily nutrition tracking data
-- =============================================
CREATE TABLE IF NOT EXISTS nutrition_days (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    date DATE NOT NULL,
    supplements JSONB DEFAULT '{"vitaminaD": false, "dinafort": false, "omega3": false, "creatina": false}'::jsonb,
    meals JSONB DEFAULT '{"desayuno": {"completed": false, "option": ""}, "snackAM": {"completed": false, "skipped": false}, "comida": {"completed": false}, "snack4pm": {"completed": false}, "snack7pm": {"completed": false}, "cena": {"completed": false}}'::jsonb,
    hydration BOOLEAN DEFAULT false,
    notes TEXT DEFAULT '',
    progress INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure one entry per user per day
    UNIQUE(user_id, date)
);

-- =============================================
-- INDEXES for better query performance
-- =============================================
CREATE INDEX IF NOT EXISTS idx_nutrition_days_user_id ON nutrition_days(user_id);
CREATE INDEX IF NOT EXISTS idx_nutrition_days_date ON nutrition_days(date);
CREATE INDEX IF NOT EXISTS idx_nutrition_days_user_date ON nutrition_days(user_id, date);
CREATE INDEX IF NOT EXISTS idx_nutrition_days_progress ON nutrition_days(progress);

-- =============================================
-- ROW LEVEL SECURITY (RLS)
-- Users can only access their own data
-- =============================================
ALTER TABLE nutrition_days ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own data
CREATE POLICY "Users can view own nutrition data" 
    ON nutrition_days 
    FOR SELECT 
    USING (auth.uid() = user_id);

-- Policy: Users can insert their own data
CREATE POLICY "Users can insert own nutrition data" 
    ON nutrition_days 
    FOR INSERT 
    WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own data
CREATE POLICY "Users can update own nutrition data" 
    ON nutrition_days 
    FOR UPDATE 
    USING (auth.uid() = user_id);

-- Policy: Users can delete their own data
CREATE POLICY "Users can delete own nutrition data" 
    ON nutrition_days 
    FOR DELETE 
    USING (auth.uid() = user_id);

-- =============================================
-- FUNCTION: Auto-update updated_at timestamp
-- =============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to auto-update timestamp
DROP TRIGGER IF EXISTS update_nutrition_days_updated_at ON nutrition_days;
CREATE TRIGGER update_nutrition_days_updated_at
    BEFORE UPDATE ON nutrition_days
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- OPTIONAL: View for streak calculation
-- =============================================
CREATE OR REPLACE VIEW user_streaks AS
SELECT 
    user_id,
    date,
    progress,
    CASE WHEN progress >= 80 THEN 1 ELSE 0 END as streak_day
FROM nutrition_days
ORDER BY user_id, date DESC;

-- =============================================
-- Grant permissions to authenticated users
-- =============================================
GRANT ALL ON nutrition_days TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;
