/**
 * YouTube Analytics - Retention Data Endpoint
 *
 * Fetches audience retention data for a specific video.
 * Requires YouTube Analytics API access via OAuth.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getValidAccessToken } from '@/lib/firebase';

const YOUTUBE_ANALYTICS_API = 'https://youtubeanalytics.googleapis.com/v2/reports';

interface RetentionDataPoint {
  timestamp: number; // seconds into video
  retention: number; // percentage (0-100)
}

interface RetentionResponse {
  success: boolean;
  videoId: string;
  data?: RetentionDataPoint[];
  averageRetention?: number;
  error?: string;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ videoId: string }> }
): Promise<NextResponse<RetentionResponse>> {
  const { videoId } = await params;

  if (!videoId) {
    return NextResponse.json(
      { success: false, videoId: '', error: 'Video ID is required' },
      { status: 400 }
    );
  }

  // Get valid access token
  const accessToken = await getValidAccessToken();

  if (!accessToken) {
    return NextResponse.json(
      {
        success: false,
        videoId,
        error: 'YouTube Analytics not connected. Please connect your account first.',
      },
      { status: 401 }
    );
  }

  try {
    // Fetch audience retention data from YouTube Analytics API
    // The audienceRetention report gives us retention percentage at each second
    const analyticsUrl = new URL(YOUTUBE_ANALYTICS_API);
    analyticsUrl.searchParams.set('ids', 'channel==MINE');
    analyticsUrl.searchParams.set('filters', `video==${videoId}`);
    analyticsUrl.searchParams.set('metrics', 'audienceWatchRatio');
    analyticsUrl.searchParams.set('dimensions', 'elapsedVideoTimeRatio');
    analyticsUrl.searchParams.set('startDate', '2000-01-01'); // All time
    analyticsUrl.searchParams.set('endDate', new Date().toISOString().split('T')[0]);

    const response = await fetch(analyticsUrl.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('YouTube Analytics API error:', errorData);

      if (response.status === 403) {
        return NextResponse.json(
          {
            success: false,
            videoId,
            error: 'Access denied. Make sure you own this video and have Analytics access.',
          },
          { status: 403 }
        );
      }

      return NextResponse.json(
        { success: false, videoId, error: 'Failed to fetch retention data' },
        { status: response.status }
      );
    }

    const analyticsData = await response.json();

    // Transform the response into our format
    // audienceWatchRatio is 0-1 where 1 = 100% retention
    // elapsedVideoTimeRatio is 0-1 representing position in video
    const retentionData: RetentionDataPoint[] = [];
    let totalRetention = 0;

    if (analyticsData.rows && analyticsData.rows.length > 0) {
      // Get video duration to convert ratio to seconds
      // For now, we'll estimate based on data points
      const dataPointCount = analyticsData.rows.length;

      analyticsData.rows.forEach((row: [number, number], index: number) => {
        const [timeRatio, watchRatio] = row;
        const retention = Math.round(watchRatio * 100);
        totalRetention += retention;

        retentionData.push({
          timestamp: Math.round(timeRatio * 100), // Percentage of video
          retention,
        });
      });
    }

    const averageRetention =
      retentionData.length > 0
        ? Math.round(totalRetention / retentionData.length)
        : 0;

    return NextResponse.json({
      success: true,
      videoId,
      data: retentionData,
      averageRetention,
    });
  } catch (error) {
    console.error('Error fetching retention data:', error);
    return NextResponse.json(
      {
        success: false,
        videoId,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
