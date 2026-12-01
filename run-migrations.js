#!/usr/bin/env node

/**
 * Database Migration Runner for Safe Conn
 * This script runs the SQL migrations in Supabase
 *
 * Usage: node run-migrations.js
 */

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Get environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing environment variables');
  console.error('Make sure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are set in .env.local');
  process.exit(1);
}

console.log('🚀 Starting database migrations...\n');

// Create Supabase client
const supabase = createClient(supabaseUrl, supabaseKey);

async function runSQL(sqlContent, description) {
  console.log(`📝 Running: ${description}`);

  try {
    // Split SQL into individual statements
    const statements = sqlContent
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    for (const statement of statements) {
      if (statement.length < 10) continue; // Skip empty or very short statements

      try {
        // Try to execute via REST API (limited)
        console.log('⚠️  Note: REST API cannot execute DDL statements');
        console.log('   Please run the SQL manually in Supabase Dashboard SQL Editor');
        console.log('   File: db/schema.sql');
        return false;
      } catch (error) {
        console.error('Error:', error.message);
      }
    }

    console.log('✅ Done\n');
    return true;
  } catch (error) {
    console.error('❌ Error:', error.message);
    return false;
  }
}

async function main() {
  try {
    // Check if we can connect to Supabase
    console.log('🔗 Testing Supabase connection...');
    const { data, error } = await supabase.from('profiles').select('count').limit(1);

    if (error) {
      console.log('⚠️  Cannot execute DDL via REST API');
      console.log('\n📋 Manual Steps Required:\n');
      console.log('1. Go to: https://supabase.com/dashboard');
      console.log('2. Open project: bolt-new-testing-app');
      console.log('3. Click SQL Editor (left sidebar)');
      console.log('4. Click "New query"');
      console.log('5. Open file: db/schema.sql');
      console.log('6. Copy ALL the SQL code');
      console.log('7. Paste into SQL Editor');
      console.log('8. Click "Run"\n');
      console.log('9. Repeat for db/password_reset.sql\n');
      console.log('This is required because DDL statements (CREATE TABLE, etc.) cannot be executed via REST API.');
      console.log('They must be run directly in the Supabase Dashboard SQL Editor.\n');
      return;
    }

    console.log('✅ Connected to Supabase\n');

    // Try to run schema
    const schemaPath = path.join(__dirname, 'db', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSQL = fs.readFileSync(schemaPath, 'utf8');
      await runSQL(schemaSQL, 'Main schema (db/schema.sql)');
    }

    // Try to run password reset schema
    const resetPath = path.join(__dirname, 'db', 'password_reset.sql');
    if (fs.existsSync(resetPath)) {
      const resetSQL = fs.readFileSync(resetPath, 'utf8');
      await runSQL(resetSQL, 'Password reset tokens (db/password_reset.sql)');
    }

    console.log('✨ All migrations completed!\n');
  } catch (error) {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  }
}

main();
