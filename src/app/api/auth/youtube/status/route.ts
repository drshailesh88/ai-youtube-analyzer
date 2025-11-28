/**
 * YouTube OAuth Status Route
 *
 * Checks if YouTube Analytics is connected.
 */

import { NextResponse } from 'next/server';
import { isYouTubeConnected } from '@/lib/firebase';

export async function GET() {
  try {
    const connected = await isYouTubeConnected();
    return NextResponse.json({ connected });
  } catch (error) {
    console.error('Error checking YouTube connection status:', error);
    return NextResponse.json({ connected: false });
  }
}
