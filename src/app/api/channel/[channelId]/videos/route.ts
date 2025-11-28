import { NextRequest, NextResponse } from 'next/server';
import { google, youtube_v3 } from 'googleapis';
import { ChannelVideo } from '@/lib/types';

export const maxDuration = 120; // 2 minutes timeout

const youtube = google.youtube('v3');
type PlaylistItemsResponse = youtube_v3.Schema$PlaylistItemListResponse;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ channelId: string }> }
) {
  try {
    const { channelId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const maxVideos = Math.min(parseInt(searchParams.get('max') || '10'), 50);

    if (!channelId) {
      return NextResponse.json(
        { success: false, error: 'Channel ID is required' },
        { status: 400 }
      );
    }

    const apiKey = process.env.YOUTUBE_DATA_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'YouTube Data API key not configured' },
        { status: 500 }
      );
    }

    console.log(`Fetching videos for channel: ${channelId} (max: ${maxVideos})`);

    // First, get the uploads playlist ID
    const channelResponse = await youtube.channels.list({
      key: apiKey,
      part: ['contentDetails'],
      id: [channelId]
    });

    if (!channelResponse.data.items || channelResponse.data.items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Channel not found' },
        { status: 404 }
      );
    }

    const uploadsPlaylistId = channelResponse.data.items[0].contentDetails?.relatedPlaylists?.uploads;

    if (!uploadsPlaylistId) {
      return NextResponse.json(
        { success: false, error: 'Could not find uploads playlist for channel' },
        { status: 404 }
      );
    }

    // Fetch videos from the uploads playlist
    const videoIds: string[] = [];
    let nextPageToken: string | undefined = undefined;

    while (videoIds.length < maxVideos) {
      const playlistResponse: { data: PlaylistItemsResponse } = await youtube.playlistItems.list({
        key: apiKey,
        part: ['contentDetails'],
        playlistId: uploadsPlaylistId,
        maxResults: Math.min(50, maxVideos - videoIds.length),
        pageToken: nextPageToken
      });

      if (!playlistResponse.data.items || playlistResponse.data.items.length === 0) {
        break;
      }

      for (const item of playlistResponse.data.items) {
        if (item.contentDetails?.videoId) {
          videoIds.push(item.contentDetails.videoId);
        }
      }

      nextPageToken = playlistResponse.data.nextPageToken || undefined;
      if (!nextPageToken) {
        break;
      }
    }

    console.log(`Found ${videoIds.length} video IDs`);

    if (videoIds.length === 0) {
      return NextResponse.json({
        success: true,
        videos: [],
        totalVideos: 0
      });
    }

    // Fetch detailed video information in batches of 50
    const videos: ChannelVideo[] = [];

    for (let i = 0; i < videoIds.length; i += 50) {
      const batchIds = videoIds.slice(i, i + 50);

      const videosResponse = await youtube.videos.list({
        key: apiKey,
        part: ['snippet', 'statistics', 'contentDetails'],
        id: batchIds
      });

      if (videosResponse.data.items) {
        for (const video of videosResponse.data.items) {
          const snippet = video.snippet!;
          const statistics = video.statistics!;
          const contentDetails = video.contentDetails!;

          videos.push({
            videoId: video.id!,
            title: snippet.title || 'Unknown Title',
            description: snippet.description || '',
            publishedAt: snippet.publishedAt || new Date().toISOString(),
            viewCount: parseInt(statistics.viewCount || '0'),
            likeCount: parseInt(statistics.likeCount || '0'),
            commentCount: parseInt(statistics.commentCount || '0'),
            duration: contentDetails.duration || 'PT0S',
            thumbnailUrl: snippet.thumbnails?.high?.url || snippet.thumbnails?.default?.url || undefined
          });
        }
      }
    }

    // Sort by published date (most recent first)
    videos.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    console.log(`Returning ${videos.length} videos with details`);

    return NextResponse.json({
      success: true,
      videos: videos,
      totalVideos: videos.length
    });

  } catch (error: unknown) {
    console.error('YouTube API error:', error);

    // Handle quota exceeded error
    const err = error as { code?: number; message?: string };
    if (err.code === 403 && err.message?.includes('quota')) {
      return NextResponse.json(
        { success: false, error: 'YouTube API quota exceeded. Please try again later.' },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
