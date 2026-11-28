import { describe, expect, it } from 'vitest';
import {
  extractYouTubeVideoId,
  parseYouTubePreviewUrl,
} from '../../utils/youtubeEmbed';

describe('youtubeEmbed helper', () => {
  it('parses standard watch, youtu.be, shorts, and embed URLs into youtube-nocookie embeds', () => {
    const cases = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?si=test123',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    ];

    for (const url of cases) {
      const parsed = parseYouTubePreviewUrl(url);
      expect(parsed.valid).toBe(true);
      expect(parsed.videoId).toBe('dQw4w9WgXcQ');
      expect(parsed.embedUrl).toBe(
        'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1'
      );
      expect(parsed.watchUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    }
  });

  it('cleanly returns invalid/null for empty or missing URLs', () => {
    expect(parseYouTubePreviewUrl(null).valid).toBe(false);
    expect(parseYouTubePreviewUrl(undefined).embedUrl).toBeNull();
    expect(parseYouTubePreviewUrl('   ').valid).toBe(false);
    expect(parseYouTubePreviewUrl('').error).toBeUndefined();
  });

  it('rejects unsafe schemes, non-YouTube domains, http links, and malformed IDs', () => {
    const badUrls = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://evil.example.com/watch?v=dQw4w9WgXcQ',
      'https://drive.google.com/file/d/12345678901/view',
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/channel/UC12345',
    ];

    for (const url of badUrls) {
      expect(extractYouTubeVideoId(url)).toBeNull();
      const parsed = parseYouTubePreviewUrl(url);
      expect(parsed.valid).toBe(false);
      expect(parsed.embedUrl).toBeNull();
      expect(parsed.error).toBeTruthy();
    }
  });
});
