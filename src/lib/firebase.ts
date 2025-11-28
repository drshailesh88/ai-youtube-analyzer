import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase only if it hasn't been initialized yet
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);

// ===========================================
// YouTube OAuth Token Management
// ===========================================

export interface YouTubeTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  scope: string;
}

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TOKEN_DOC_ID = 'current_user'; // Single-user mode

/**
 * Get stored YouTube tokens from Firebase
 */
export async function getYouTubeTokens(): Promise<YouTubeTokens | null> {
  try {
    const tokenDocRef = doc(db, 'youtube_tokens', TOKEN_DOC_ID);
    const tokenDoc = await getDoc(tokenDocRef);

    if (!tokenDoc.exists()) {
      return null;
    }

    return tokenDoc.data() as YouTubeTokens;
  } catch (error) {
    console.error('Error getting YouTube tokens:', error);
    return null;
  }
}

/**
 * Check if YouTube Analytics is connected
 */
export async function isYouTubeConnected(): Promise<boolean> {
  const tokens = await getYouTubeTokens();
  return tokens !== null && tokens.refreshToken !== null;
}

/**
 * Get a valid access token, refreshing if necessary
 */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = await getYouTubeTokens();

  if (!tokens) {
    return null;
  }

  // Check if token is still valid (with 5 min buffer)
  if (tokens.expiresAt > Date.now() + 5 * 60 * 1000) {
    return tokens.accessToken;
  }

  // Token expired, try to refresh
  if (!tokens.refreshToken) {
    console.error('No refresh token available');
    return null;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error('OAuth credentials not configured');
    return null;
  }

  try {
    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: tokens.refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!response.ok) {
      console.error('Token refresh failed:', await response.text());
      return null;
    }

    const newTokens = await response.json();

    // Update stored tokens
    const tokenDocRef = doc(db, 'youtube_tokens', TOKEN_DOC_ID);
    await setDoc(
      tokenDocRef,
      {
        accessToken: newTokens.access_token,
        expiresAt: Date.now() + newTokens.expires_in * 1000,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return newTokens.access_token;
  } catch (error) {
    console.error('Error refreshing token:', error);
    return null;
  }
}

/**
 * Disconnect YouTube Analytics (remove tokens)
 */
export async function disconnectYouTube(): Promise<boolean> {
  try {
    const tokenDocRef = doc(db, 'youtube_tokens', TOKEN_DOC_ID);
    await setDoc(tokenDocRef, {
      accessToken: null,
      refreshToken: null,
      expiresAt: 0,
      scope: '',
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    console.error('Error disconnecting YouTube:', error);
    return false;
  }
}

export { app, db };
