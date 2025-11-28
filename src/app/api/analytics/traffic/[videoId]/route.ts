/**
 * YouTube Analytics - Traffic Sources Endpoint
 *
 * Fetches traffic source data for a specific video.
 * Requires YouTube Analytics API access via OAuth.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getValidAccessToken } from '@/lib/firebase';

const YOUTUBE_ANALYTICS_API = 'https://youtubeanalytics.googleapis.com/v2/reports';

interface TrafficSource {
  source: string;
  views: number;
  percentage: number;
}

interface DemographicData {
  ageGroup: string;
  gender: string;
  percentage: number;
}

interface TrafficResponse {
  success: boolean;
  videoId: string;
  trafficSources?: TrafficSource[];
  demographics?: DemographicData[];
  totalViews?: number;
  error?: string;
}

// Traffic source type mapping
const TRAFFIC_SOURCE_NAMES: Record<string, string> = {
  ADVERTISING: 'YouTube Ads',
  ANNOTATION: 'Annotations',
  CAMPAIGN_CARD: 'Campaign Cards',
  END_SCREEN: 'End Screens',
  EXT_URL: 'External Websites',
  HASHTAGS: 'Hashtags',
  LIVE_REDIRECT: 'Live Redirect',
  NO_LINK_EMBEDDED: 'Embedded (No Link)',
  NO_LINK_OTHER: 'Other (No Link)',
  NOTIFICATION: 'Notifications',
  PLAYLIST: 'Playlists',
  PROMOTED: 'Promoted',
  RELATED_VIDEO: 'Suggested Videos',
  SHORTS: 'Shorts Feed',
  SUBSCRIBER: 'Subscriber Feed',
  YT_CHANNEL: 'Channel Page',
  YT_OTHER_PAGE: 'Other YouTube Pages',
  YT_PLAYLIST_PAGE: 'Playlist Pages',
  YT_SEARCH: 'YouTube Search',
  UNKNOWN: 'Unknown',
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ videoId: string }> }
): Promise<NextResponse<TrafficResponse>> {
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
    // Fetch traffic source data
    const trafficUrl = new URL(YOUTUBE_ANALYTICS_API);
    trafficUrl.searchParams.set('ids', 'channel==MINE');
    trafficUrl.searchParams.set('filters', `video==${videoId}`);
    trafficUrl.searchParams.set('metrics', 'views');
    trafficUrl.searchParams.set('dimensions', 'insightTrafficSourceType');
    trafficUrl.searchParams.set('startDate', '2000-01-01');
    trafficUrl.searchParams.set('endDate', new Date().toISOString().split('T')[0]);
    trafficUrl.searchParams.set('sort', '-views');

    const trafficResponse = await fetch(trafficUrl.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    if (!trafficResponse.ok) {
      const errorData = await trafficResponse.text();
      console.error('YouTube Analytics API error (traffic):', errorData);

      if (trafficResponse.status === 403) {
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
        { success: false, videoId, error: 'Failed to fetch traffic data' },
        { status: trafficResponse.status }
      );
    }

    const trafficData = await trafficResponse.json();

    // Calculate total views and transform data
    let totalViews = 0;
    const rawSources: { source: string; views: number }[] = [];

    if (trafficData.rows && trafficData.rows.length > 0) {
      trafficData.rows.forEach((row: [string, number]) => {
        const [sourceType, views] = row;
        totalViews += views;
        rawSources.push({
          source: TRAFFIC_SOURCE_NAMES[sourceType] || sourceType,
          views,
        });
      });
    }

    // Calculate percentages
    const trafficSources: TrafficSource[] = rawSources.map((source) => ({
      source: source.source,
      views: source.views,
      percentage: totalViews > 0 ? Math.round((source.views / totalViews) * 100) : 0,
    }));

    // Fetch demographics data (age/gender)
    const demographicsUrl = new URL(YOUTUBE_ANALYTICS_API);
    demographicsUrl.searchParams.set('ids', 'channel==MINE');
    demographicsUrl.searchParams.set('filters', `video==${videoId}`);
    demographicsUrl.searchParams.set('metrics', 'viewerPercentage');
    demographicsUrl.searchParams.set('dimensions', 'ageGroup,gender');
    demographicsUrl.searchParams.set('startDate', '2000-01-01');
    demographicsUrl.searchParams.set('endDate', new Date().toISOString().split('T')[0]);

    let demographics: DemographicData[] = [];

    try {
      const demographicsResponse = await fetch(demographicsUrl.toString(), {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });

      if (demographicsResponse.ok) {
        const demographicsData = await demographicsResponse.json();

        if (demographicsData.rows && demographicsData.rows.length > 0) {
          demographics = demographicsData.rows.map((row: [string, string, number]) => ({
            ageGroup: row[0],
            gender: row[1] === 'FEMALE' ? 'Female' : row[1] === 'MALE' ? 'Male' : 'Other',
            percentage: Math.round(row[2] * 100) / 100,
          }));
        }
      }
    } catch (demoError) {
      // Demographics are optional, continue without them
      console.warn('Could not fetch demographics:', demoError);
    }

    return NextResponse.json({
      success: true,
      videoId,
      trafficSources,
      demographics,
      totalViews,
    });
  } catch (error) {
    console.error('Error fetching traffic data:', error);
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
