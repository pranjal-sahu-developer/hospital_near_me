# Google Maps API Setup Guide

## Fix "This page can't load Google Maps correctly" Error

This error occurs when your Google Maps API key is not properly configured. Follow these steps:

### Step 1: Go to Google Cloud Console
1. Visit [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project (or create a new one)

### Step 2: Enable Required APIs
1. Go to **APIs & Services** → **Library**
2. Search for and enable these APIs:
   - **Maps JavaScript API** (required)
   - **Places API** (optional, for places search)

### Step 3: Configure API Key Restrictions
1. Go to **APIs & Services** → **Credentials**
2. Click on your API key (or create a new one)
3. Under **API restrictions**, select **Restrict key**
4. Choose **Maps JavaScript API** and **Places API** (if using)
5. Under **Application restrictions**:
   - Select **HTTP referrers (web sites)**
   - Click **Add an item** and add:
     - `localhost:*` (for development)
     - `127.0.0.1:*` (for development)
     - `http://localhost:3000/*` (for React dev server)
     - Your production domain (e.g., `https://yourdomain.com/*`)

### Step 4: Enable Billing (Required)
1. Go to **Billing** in Google Cloud Console
2. Link a billing account to your project
3. Note: Google provides $200 free credit per month for Maps API

### Step 5: Update Your API Key
1. Copy your API key from Google Cloud Console
2. Create a `.env` file in your project root:
   ```
   REACT_APP_GOOGLE_MAPS_API_KEY=your_api_key_here
   ```
3. Restart your development server

### Alternative: Use Environment Variable
The code now supports using `REACT_APP_GOOGLE_MAPS_API_KEY` from your `.env` file.

### Quick Fix for Development
If you just want to test locally:
1. In Google Cloud Console → Credentials → Your API Key
2. Under **Application restrictions**, select **None** (temporary, for testing only)
3. Under **API restrictions**, make sure **Maps JavaScript API** is enabled
4. **Warning**: Don't use "None" restrictions in production!

### Troubleshooting
- **Error persists?** Clear browser cache and restart dev server
- **Still not working?** Check browser console for specific error messages
- **Billing required?** Yes, Google Maps API requires billing to be enabled (but has free tier)
