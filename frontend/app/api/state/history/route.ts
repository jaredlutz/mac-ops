import { NextRequest, NextResponse } from 'next/server';

async function getNeonStore() {
  const module = await import('@/../../src/storage/neon-store');
  return module.getNeonStore();
}

export async function GET(request: NextRequest) {
  try {
    const deviceId = request.headers.get('x-device-id') || request.nextUrl.searchParams.get('deviceId') || 'default';
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '100', 10);

    const neonStore = getNeonStore();
    const history = await neonStore.getStateHistory(deviceId, limit);

    return NextResponse.json({
      transitions: history,
      total: history.length
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

