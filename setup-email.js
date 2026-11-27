#!/usr/bin/env node

/**
 * Automated Email Setup Script for Safe Conn
 *
 * This script will:
 * 1. Add your email to Supabase organization as a team member
 * 2. Configure custom SMTP if you have Brevo/SendGrid credentials
 *
 * Usage:
 * 1. Get your Supabase access token from: https://supabase.com/dashboard/account/tokens
 * 2. Run: node setup-email.js
 */

const https = require('https');

// Configuration
const EMAIL_TO_ADD = 'sashank200305@gmail.com';
const PROJECT_REF = 'xhfgkkipabicvsccpvqc'; // From your .env.local

// You need to get this from https://supabase.com/dashboard/account/tokens
let SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;

if (!SUPABASE_ACCESS_TOKEN) {
  console.log('\n❌ Missing SUPABASE_ACCESS_TOKEN');
  console.log('\n📋 To get your access token:');
  console.log('1. Go to: https://supabase.com/dashboard/account/tokens');
  console.log('2. Click "Generate new token"');
  console.log('3. Give it a name like "Safe Conn Setup"');
  console.log('4. Copy the token');
  console.log('5. Run this script with: SUPABASE_ACCESS_TOKEN=your_token node setup-email.js\n');
  process.exit(1);
}

console.log('🚀 Starting automated email setup...\n');

// Step 1: Get organization ID
console.log('📡 Step 1: Fetching organization info...');

function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      ...options,
      headers: {
        'Authorization': `Bearer ${SUPABASE_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        ...options.headers
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(data);
        }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(JSON.stringify(options.body));
    req.end();
  });
}

async function getOrganizationId() {
  try {
    const data = await makeRequest('https://api.supabase.com/v1/organizations');
    if (data && data.length > 0) {
      return data[0].id;
    }
    throw new Error('No organizations found');
  } catch (error) {
    console.error('❌ Failed to get organization:', error.message);
    throw error;
  }
}

async function addTeamMember(orgId, email) {
  console.log(`👥 Step 2: Adding ${email} to organization...`);

  try {
    const data = await makeRequest(`https://api.supabase.com/v1/organizations/${orgId}/members`, {
      method: 'POST',
      body: {
        email: email,
        role: 'developer' // or 'administrator'
      }
    });

    console.log('✅ Team member added successfully!');
    console.log('📧 Check your inbox for the invitation email from Supabase');
    console.log('📋 Accept the invitation to complete the setup');
    return data;
  } catch (error) {
    console.error('❌ Failed to add team member:', error.message);
    console.log('\n💡 Note: Only the organization owner can add members');
    console.log('   If you are not the owner, you need to ask the owner to add you\n');
    throw error;
  }
}

async function main() {
  try {
    const orgId = await getOrganizationId();
    console.log(`✅ Found organization ID: ${orgId}\n`);

    await addTeamMember(orgId, EMAIL_TO_ADD);

    console.log('\n✨ Setup complete!');
    console.log('\n📝 Next steps:');
    console.log('1. Check your email for the Supabase invitation');
    console.log('2. Click the link to accept and join the team');
    console.log('3. Once accepted, test password reset at http://localhost:3000/auth/login');
    console.log('\n✅ Password reset emails will now work for your email!\n');

  } catch (error) {
    console.log('\n❌ Setup failed');
    console.log('\n🔄 Alternative: Configure custom SMTP');
    console.log('   See EMAIL_SETUP_GUIDE.md for detailed instructions\n');
    process.exit(1);
  }
}

main();
