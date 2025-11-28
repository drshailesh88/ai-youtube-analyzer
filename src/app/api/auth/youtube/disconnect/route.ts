/**
 * YouTube OAuth Disconnect Route
 *
 * Removes stored OAuth tokens.
 */

import { NextResponse } from 'next/server';
import { disconnectYouTube } from '@/lib/firebase';

export async function POST() {
  try {
    const success = await disconnectYouTube();

    if (success) {
      return NextResponse.json({ success: true, message: 'YouTube Analytics disconnected' });
    } else {
      return NextResponse.json(
        { success: false, error: 'Failed to disconnect' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Error disconnecting YouTube:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
