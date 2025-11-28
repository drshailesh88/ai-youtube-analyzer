import { NextRequest, NextResponse } from 'next/server';
import { extractChannelIdentifier } from '@/lib/utils';
import { google } from 'googleapis';
import { ChannelInfo } from '@/lib/types';

export const maxDuration = 60; // 1 minute timeout

const youtube = google.youtube('v3');

export async function POST(request: NextRequest) {
  try {
    const { url } = await request.json();

    if (!url) {
      return NextResponse.json(
        { success: false, error: 'Channel URL is required' },
        { status: 400 }
      );
    }

    const identifier = extractChannelIdentifier(url);
    if (!identifier) {
      return NextResponse.json(
        { success: false, error: 'Invalid YouTube channel URL. Supported formats: youtube.com/channel/ID, youtube.com/@handle, youtube.com/c/name, youtube.com/user/name' },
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

    console.log(`Fetching channel data for: ${identifier.type}=${identifier.value}`);

    let channelId: string | null = null;

    // If we have a direct channel ID, use it
    if (identifier.type === 'id') {
      channelId = identifier.value;
    } else {
      // For handles, custom URLs, or usernames, we need to search/resolve
      // Use the search API to find the channel
      let searchQuery = '';

      if (identifier.type === 'handle') {
        // Search for the handle
        searchQuery = `@${identifier.value}`;
      } else {
        searchQuery = identifier.value;
      }

      // Try to get channel by forHandle first (for @handles)
      if (identifier.type === 'handle') {
        try {
          const handleResponse = await youtube.channels.list({
            key: apiKey,
            part: ['id'],
            forHandle: identifier.value
          });

          if (handleResponse.data.items && handleResponse.data.items.length > 0) {
            channelId = handleResponse.data.items[0].id || null;
          }
        } catch (e) {
          console.log('Handle lookup failed, trying search...', e);
        }
      }

      // If still no channel ID, try search
      if (!channelId) {
        const searchResponse = await youtube.search.list({
          key: apiKey,
          part: ['snippet'],
          q: searchQuery,
          type: ['channel'],
          maxResults: 1
        });

        if (searchResponse.data.items && searchResponse.data.items.length > 0) {
          channelId = searchResponse.data.items[0].snippet?.channelId || null;
        }
      }
    }

    if (!channelId) {
      return NextResponse.json(
        { success: false, error: 'Channel not found' },
        { status: 404 }
      );
    }

    // Fetch full channel details
    const channelResponse = await youtube.channels.list({
      key: apiKey,
      part: ['snippet', 'statistics', 'brandingSettings', 'contentDetails'],
      id: [channelId]
    });

    if (!channelResponse.data.items || channelResponse.data.items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Channel not found' },
        { status: 404 }
      );
    }

    const channel = channelResponse.data.items[0];
    const snippet = channel.snippet!;
    const statistics = channel.statistics!;

    console.log(`Channel found: ${snippet.title}`);

    const channelInfo: ChannelInfo = {
      channelId: channelId,
      channelName: snippet.title || 'Unknown Channel',
      channelUrl: `https://www.youtube.com/channel/${channelId}`,
      subscriberCount: parseInt(statistics.subscriberCount || '0'),
      videoCount: parseInt(statistics.videoCount || '0'),
      viewCount: parseInt(statistics.viewCount || '0'),
      description: snippet.description || '',
      customUrl: snippet.customUrl || undefined,
      thumbnailUrl: snippet.thumbnails?.high?.url || snippet.thumbnails?.default?.url || undefined,
      country: snippet.country || undefined,
      publishedAt: snippet.publishedAt || new Date().toISOString()
    };

    return NextResponse.json({
      success: true,
      channel: channelInfo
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
