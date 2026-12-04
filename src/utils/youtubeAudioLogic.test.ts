import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeEmbedUrl,
  buildYouTubePlayerVars,
  mapYouTubeStateToIsPlaying,
  shouldSeekInitialStart,
  WEDDING_YOUTUBE_START_SECONDS,
  WEDDING_YOUTUBE_VIDEO_ID,
  YT_STATE,
} from './youtubeAudioLogic.ts';

test('YouTube config targets exact video ivrumxRUz_Y at 9 seconds with autoplay disabled', () => {
  assert.equal(WEDDING_YOUTUBE_VIDEO_ID, 'ivrumxRUz_Y');
  assert.equal(WEDDING_YOUTUBE_START_SECONDS, 9);

  const origin = 'https://ais-pre-example.run.app';
  const vars = buildYouTubePlayerVars(origin);
  assert.equal(vars.autoplay, 0);
  assert.equal(vars.start, 9);
  assert.equal(vars.playsinline, 1);
  assert.equal(vars.enablejsapi, 1);
  assert.equal(vars.origin, origin);

  const embedUrl = buildYouTubeEmbedUrl(origin);
  assert.match(embedUrl, /^https:\/\/www\.youtube\.com\/embed\/ivrumxRUz_Y\?/);
  assert.match(embedUrl, /start=9/);
  assert.match(embedUrl, /enablejsapi=1/);
  assert.match(embedUrl, /playsinline=1/);
});

test('shouldSeekInitialStart enforces 9s start before verification when playback begins earlier', () => {
  assert.equal(shouldSeekInitialStart(false, 0), true);
  assert.equal(shouldSeekInitialStart(false, 2.3), true);
  assert.equal(shouldSeekInitialStart(false, 9.1), false);
  assert.equal(shouldSeekInitialStart(true, 1.0), false);
});

test('mapYouTubeStateToIsPlaying reflects actual YT player states without faking playback', () => {
  assert.equal(mapYouTubeStateToIsPlaying(YT_STATE.PLAYING, false), true);
  assert.equal(mapYouTubeStateToIsPlaying(YT_STATE.PAUSED, true), false);
  assert.equal(mapYouTubeStateToIsPlaying(YT_STATE.ENDED, true), false);
  assert.equal(mapYouTubeStateToIsPlaying(YT_STATE.CUED, true), false);
  assert.equal(mapYouTubeStateToIsPlaying(YT_STATE.BUFFERING, true), true);
  assert.equal(mapYouTubeStateToIsPlaying(YT_STATE.BUFFERING, false), false);
});
