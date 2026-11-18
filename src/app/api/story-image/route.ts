import {NextRequest} from 'next/server';
import {getSession} from '@/lib/auth';

/**
 * Same-origin copy of a story photo, for the story map's "Download video".
 *
 * The video is drawn on a canvas, and a canvas that has drawn an image from
 * another site without CORS can't be read back into a video. The story
 * photos (CloudFront / S3) and the Cityzens app photos (Spotteron) don't send
 * CORS headers, so the browser asks for them here instead. Only signed-in
 * users, only images, and only from these hosts: this is not an open proxy.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_HOSTS = new Set(['d1ysxofx1b4k09.cloudfront.net', 'cityzens-website.s3.eu-north-1.amazonaws.com', 'dl.spotteron.com']);
const MAX_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 20_000;

export async function GET(request: NextRequest): Promise<Response> {
  if (!(await getSession())) return Response.json({detail: 'Not signed in'}, {status: 401});

  const raw = request.nextUrl.searchParams.get('url');
  let url: URL;
  try {
    url = new URL(raw ?? '');
  } catch {
    return Response.json({detail: 'Bad url'}, {status: 400});
  }
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname)) {
    return Response.json({detail: 'Host not allowed'}, {status: 400});
  }

  let upstream: Response;
  try {
    upstream = await fetch(url, {signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow'});
  } catch {
    return Response.json({detail: 'Could not fetch the image'}, {status: 502});
  }
  if (!upstream.ok || !upstream.body) return Response.json({detail: 'Could not fetch the image'}, {status: 502});

  // Spotteron serves photos without an extension and sometimes without a precise type.
  const type = upstream.headers.get('content-type') ?? '';
  if (type && !type.startsWith('image/') && !type.startsWith('application/octet-stream') && !type.startsWith('binary/octet-stream')) {
    return Response.json({detail: 'Not an image'}, {status: 415});
  }
  const length = Number(upstream.headers.get('content-length') ?? 0);
  if (length > MAX_BYTES) return Response.json({detail: 'Image too large'}, {status: 413});

  const body = await upstream.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return Response.json({detail: 'Image too large'}, {status: 413});

  return new Response(body, {
    status: 200,
    headers: {
      'content-type': type.startsWith('image/') ? type : 'image/jpeg',
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}
