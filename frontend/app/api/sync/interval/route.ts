import { NextRequest, NextResponse } from 'next/server';

async function getSyncEngine() {
  const module = await import('@/../../src/core/sync-engine');
  return module.getSyncEngine();
}

async function getStateMachine() {
  const module = await import('@/../../src/core/state-machine');
  return module.getStateMachine();
}

export async function GET(request: NextRequest) {
  try {
    const syncEngine = getSyncEngine();
    const stateMachine = getStateMachine();
    const currentState = stateMachine.getCurrentState();

    if (!syncEngine) {
      return NextResponse.json({
        currentInterval: null,
        state: currentState,
        isPaused: false,
        pauseReason: null,
        nextSyncTime: null
      });
    }

    return NextResponse.json({
      currentInterval: syncEngine.getCurrentInterval(),
      state: currentState,
      isPaused: syncEngine.isPaused(),
      pauseReason: 'getPauseReason' in syncEngine ? syncEngine.getPauseReason() : null,
      nextSyncTime: 'getNextSyncTime' in syncEngine ? syncEngine.getNextSyncTime() : null
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

