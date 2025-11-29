import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { SaveChannelHistoryRequest } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body: SaveChannelHistoryRequest = await request.json();

    // Validate required fields
    if (!body.channelId || !body.channelName || !body.analysis) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Save to Firebase in 'channel_analyses' collection
    const docRef = await addDoc(collection(db, 'channel_analyses'), {
      channelId: body.channelId,
      channelName: body.channelName,
      channelUrl: body.channelUrl,
      modelUsed: body.modelUsed,
      videosAnalyzed: body.videosAnalyzed || 0,
      subscriberCount: body.analysis.channelInfo?.subscriberCount || 0,
      analysis: body.analysis,
      createdAt: serverTimestamp()
    });

    console.log(`Channel analysis saved with ID: ${docRef.id}`);

    return NextResponse.json({
      success: true,
      message: 'Channel analysis saved successfully',
      docId: docRef.id
    });

  } catch (error) {
    console.error('Error saving channel analysis to Firebase:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
