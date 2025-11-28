/**
 * YouTube OAuth Callback Route
 *
 * Handles the OAuth callback from Google, exchanges code for tokens,
 * and stores the refresh token in Firebase.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const state = searchParams.get('state');

  // Handle errors from Google
  if (error) {
    const errorDescription = searchParams.get('error_description') || 'Unknown error';
    return NextResponse.redirect(
      new URL(`/?auth_error=${encodeURIComponent(errorDescription)}`, request.url)
    );
  }

  // Verify we have a code
  if (!code) {
    return NextResponse.redirect(
      new URL('/?auth_error=No authorization code received', request.url)
    );
  }

  // Verify state parameter (basic CSRF protection)
  if (!state) {
    return NextResponse.redirect(
      new URL('/?auth_error=Missing state parameter', request.url)
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3010/api/auth/youtube/callback';

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL('/?auth_error=OAuth credentials not configured', request.url)
    );
  }

  try {
    // Exchange authorization code for tokens
    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text();
      console.error('Token exchange error:', errorData);
      return NextResponse.redirect(
        new URL('/?auth_error=Failed to exchange authorization code', request.url)
      );
    }

    const tokens: TokenResponse = await tokenResponse.json();

    // Store tokens in Firebase
    // Using a single document for simplicity (single-user mode)
    // In production, you'd associate this with a user ID
    const tokenDocRef = doc(db, 'youtube_tokens', 'current_user');
    await setDoc(tokenDocRef, {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      expiresAt: Date.now() + tokens.expires_in * 1000,
      scope: tokens.scope,
      updatedAt: serverTimestamp(),
    });

    // Redirect back to app with success
    return NextResponse.redirect(
      new URL('/?auth_success=YouTube Analytics connected', request.url)
    );
  } catch (error) {
    console.error('OAuth callback error:', error);
    return NextResponse.redirect(
      new URL('/?auth_error=Failed to complete authentication', request.url)
    );
  }
}
