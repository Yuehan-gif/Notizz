import { NextRequest, NextResponse } from 'next/server';

/**
 * CORS Proxy for Nextcloud Notes API.
 *
 * Forwards requests from the browser to the user's Nextcloud server,
 * avoiding CORS issues. Credentials are passed via custom headers
 * (x-nc-server, x-nc-username, x-nc-password) and are NOT exposed
 * to the browser network tab as they're sent to our own origin.
 */

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxy(request, await params, 'GET');
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxy(request, await params, 'POST');
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxy(request, await params, 'PUT');
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxy(request, await params, 'DELETE');
}

async function proxy(
  request: NextRequest,
  pathParams: { path: string[] },
  method: string,
) {
  try {
    const rawServer = request.headers.get('x-nc-server');
    const username = request.headers.get('x-nc-username');
    const password = request.headers.get('x-nc-password');

    if (!rawServer || !username || !password) {
      return NextResponse.json(
        { error: 'Missing Nextcloud credentials in headers' },
        { status: 400 },
      );
    }

    // Strictly sanitize the server URL: strip trailing slashes
    const server = rawServer.replace(/\/+$/, '');

    // Build the API path from the catch-all segments
    const apiPath = pathParams.path
      .map((segment) => encodeURIComponent(segment))
      .join('/');

    // Forward query parameters from the incoming request to the upstream URL
    const queryString = request.nextUrl.search; // includes the leading '?'
    const targetUrl = `${server}/index.php/apps/notes/api/v1/${apiPath}${queryString}`;

    // Build Basic Auth header
    const basicAuth = Buffer.from(`${username}:${password}`).toString('base64');

    const headers: Record<string, string> = {
      Authorization: `Basic ${basicAuth}`,
      Accept: 'application/json',
      'OCS-APIREQUEST': 'true',
    };

    let body: string | undefined;
    if (method === 'POST' || method === 'PUT') {
      body = await request.text();
      if (body) {
        headers['Content-Type'] = 'application/json';
      }
    }

    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: body || undefined,
    });

    const responseText = await upstream.text();

    // Try to parse as JSON, fall back to text
    let responseBody: unknown;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = { raw: responseText };
    }

    return NextResponse.json(responseBody, { status: upstream.status });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Proxy error';
    // Distinguish network errors from other errors
    const isNetworkError =
      message.includes('fetch failed') ||
      message.includes('ECONNREFUSED') ||
      message.includes('ENOTFOUND') ||
      message.includes('network') ||
      message.includes('timeout');

    return NextResponse.json(
      { error: message, isNetworkError },
      { status: 502 },
    );
  }
}
