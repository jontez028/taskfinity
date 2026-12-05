# Taskfinity — Complete Deployment Guide

Get your platform live on the internet, step by step.

---

## Overview

| What | Where | Cost |
|------|-------|------|
| Backend (Node.js) | Railway | Free tier |
| Database (PostgreSQL) | Railway | Free tier |
| Frontend (HTML files) | Vercel | Free |
| Domain name | Namecheap | ~$12/year |

---

## STEP 1 — Get Your API Keys

Before deploying, you need accounts and keys from each service.

### Stripe
1. Go to https://dashboard.stripe.com/register
2. Create a free account
3. Go to Developers → API Keys
4. Copy your **Publishable key** and **Secret key** (test keys for now)
5. For webhooks: Developers → Webhooks → Add endpoint
   - URL: `https://your-api.railway.app/api/payments/stripe/webhook`
   - Events: `payment_intent.succeeded`
   - Copy the **Signing secret**

### PayPal
1. Go to https://developer.paypal.com
2. Log in or create account
3. My Apps & Credentials → Create App
4. Copy **Client ID** and **Secret** (Sandbox for testing)

### MPESA (Safaricom Daraja)
1. Go to https://developer.safaricom.co.ke
2. Create an account → Go to My Apps → Create App
3. Enable **Lipa Na M-Pesa Sandbox**
4. Copy **Consumer Key** and **Consumer Secret**
5. Shortcode: use `174379` for sandbox testing
6. Passkey: use `bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919` for sandbox

### SendGrid
1. Go to https://app.sendgrid.com
2. Create free account (100 emails/day free)
3. Settings → API Keys → Create API Key (Full Access)
4. Copy the key — **you only see it once**
5. Settings → Sender Authentication → verify your email/domain

---

## STEP 2 — Deploy Backend to Railway

Railway hosts your Node.js server and PostgreSQL database together.

### 2a. Push code to GitHub first

Install Git if you don't have it: https://git-scm.com

In your terminal, inside the `taskfinity/` folder:
```bash
git init
git add .
git commit -m "Initial Taskfinity backend"
```

Create a new repo on https://github.com/new (name it `taskfinity`)
Then:
```bash
git remote add origin https://github.com/YOUR_USERNAME/taskfinity.git
git branch -M main
git push -u origin main
```

### 2b. Deploy to Railway

1. Go to https://railway.app and sign up with GitHub
2. Click **New Project** → **Deploy from GitHub repo**
3. Select your `taskfinity` repository
4. Railway will detect Node.js automatically

### 2c. Add PostgreSQL database on Railway

1. In your Railway project, click **+ New**
2. Select **Database** → **PostgreSQL**
3. Railway creates the database and gives you connection details

### 2d. Set environment variables on Railway

In your Railway project → your Node.js service → **Variables** tab, add:

```
NODE_ENV=production
PORT=5000
DB_HOST=<from Railway PostgreSQL>
DB_PORT=<from Railway PostgreSQL>
DB_NAME=<from Railway PostgreSQL>
DB_USER=<from Railway PostgreSQL>
DB_PASSWORD=<from Railway PostgreSQL>
JWT_SECRET=your_long_random_secret_here
JWT_EXPIRES_IN=7d
CLIENT_URL=https://your-frontend.vercel.app
SERVER_URL=https://your-api.railway.app
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
PAYPAL_CLIENT_ID=...
PAYPAL_CLIENT_SECRET=...
MPESA_CONSUMER_KEY=...
MPESA_CONSUMER_SECRET=...
MPESA_SHORTCODE=174379
MPESA_PASSKEY=...
SENDGRID_API_KEY=SG....
FROM_EMAIL=noreply@yourdomain.com
```

Numeric JWT expiry values are interpreted as seconds. Values shorter than one day are raised to one day because the app does not use refresh tokens.

### 2e. Run database schema on Railway

In Railway, click your PostgreSQL service → **Connect** → copy the connection string.

Then run locally:
```bash
psql "your_railway_connection_string" -f database/schema.sql
```

Or use Railway's built-in query editor to paste and run the schema.

### 2f. Set start command

In Railway → your service → Settings → set:
```
Start Command: npm start
Root Directory: server
```

Your API will be live at something like:
```
https://taskfinity-production.up.railway.app
```

---

## STEP 3 — Deploy Frontend to Vercel

### 3a. Prepare frontend files

Update the `API` constant in both `taskfinity.html` and `dashboard.html`:
```javascript
// Change this line in both files:
const API = 'https://your-api.railway.app/api';
```

### 3b. Deploy to Vercel

1. Go to https://vercel.com and sign up with GitHub
2. Click **Add New Project**
3. Import your GitHub repository
4. Set **Root Directory** to `client`
5. Click **Deploy**

Your frontend will be live at:
```
https://taskfinity.vercel.app
```

### 3c. Update CORS on Railway

Go back to Railway → update `CLIENT_URL` variable to your Vercel URL:
```
CLIENT_URL=https://taskfinity.vercel.app
```

---

## STEP 4 — Connect a Custom Domain (Optional)

### Get a domain
- Namecheap: https://namecheap.com (~$12/year for .com)
- Recommended: `taskfinity.com` or `taskfinity.io`

### Connect to Vercel (frontend)
1. Vercel → your project → Settings → Domains
2. Add your domain: `taskfinity.com`
3. Vercel shows you DNS records to add in Namecheap

### Connect to Railway (backend API)
1. Railway → your service → Settings → Custom Domain
2. Add: `api.taskfinity.com`
3. Add CNAME record in Namecheap pointing to Railway

Result:
- Frontend: `https://taskfinity.com`
- API: `https://api.taskfinity.com`

---

## STEP 5 — Install new packages locally

After downloading the new zip, run in your server folder:
```bash
npm install
```

This installs the new packages: `stripe`, `@paypal/checkout-server-sdk`, `@sendgrid/mail`, `axios`

---

## STEP 6 — Test payments locally

### Stripe test cards
Use these card numbers in test mode:
- ✅ Success: `4242 4242 4242 4242`
- ❌ Decline: `4000 0000 0000 0002`
- Use any future expiry date and any 3-digit CVC

### PayPal sandbox
Use sandbox buyer account from https://developer.paypal.com/dashboard/accounts

### MPESA sandbox
Use phone number `254708374149` for sandbox testing

---

## STEP 7 — Go Live (Switch to Production)

When ready for real money:

1. **Stripe**: Switch from `sk_test_` to `sk_live_` keys in Railway
2. **PayPal**: Switch from Sandbox to Live environment in `paymentsController.js`
3. **MPESA**: Change sandbox URL to `https://api.safaricom.co.ke` in `paymentsController.js`
4. **SendGrid**: Verify your sending domain for better deliverability

---

## Quick Checklist

- [ ] Stripe account created, API keys copied
- [ ] PayPal developer account, sandbox app created
- [ ] MPESA Daraja app created, credentials copied
- [ ] SendGrid account, API key copied, sender verified
- [ ] GitHub repo created, code pushed
- [ ] Railway project created, PostgreSQL added
- [ ] All env variables set in Railway
- [ ] Database schema run on Railway PostgreSQL
- [ ] Frontend deployed to Vercel
- [ ] API constant updated in HTML files to Railway URL
- [ ] Custom domain connected (optional)
- [ ] Test payment with Stripe test card
- [ ] Test signup + welcome email received

---

## API Endpoints Summary (Full)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/signup` | Register |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Get current user |
| GET | `/api/jobs` | Browse jobs |
| POST | `/api/jobs` | Post job (client) |
| POST | `/api/jobs/:id/apply` | Apply to job (freelancer) |
| GET | `/api/freelancers` | Browse freelancers |
| PUT | `/api/freelancers/profile` | Update profile |
| GET | `/api/messages/conversations` | Get conversations |
| POST | `/api/messages/:userId` | Send message |
| POST | `/api/contracts` | Create contract (client) |
| GET | `/api/contracts/my` | Get my contracts |
| POST | `/api/payments/stripe/create-intent` | Stripe escrow |
| POST | `/api/payments/paypal/create-order` | PayPal escrow |
| POST | `/api/payments/mpesa/stkpush` | MPESA STK push |
| POST | `/api/payments/release/:contractId` | Release escrow |
| POST | `/api/reviews` | Leave a review |
