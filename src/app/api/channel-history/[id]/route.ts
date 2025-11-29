import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Channel analysis ID is required' },
        { status: 400 }
      );
    }

    const docRef = doc(db, 'channel_analyses', id);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      return NextResponse.json(
        { success: false, error: 'Channel analysis not found' },
        { status: 404 }
      );
    }

    const data = docSnap.data();

    return NextResponse.json({
      success: true,
      id: docSnap.id,
      channelId: data.channelId,
      channelName: data.channelName,
      channelUrl: data.channelUrl,
      modelUsed: data.modelUsed,
      videosAnalyzed: data.videosAnalyzed,
      subscriberCount: data.subscriberCount,
      analysis: data.analysis,
      createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString()
    });

  } catch (error) {
    console.error('Error fetching channel analysis:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
