import type { EnhancedSnapshot } from '../metrics.js';
import type { StateTransition } from './types.js';
import { getStateStore } from '../storage/state-store.js';
import { getHistoryStore } from '../storage/history-store.js';

export type SystemState = 'NORMAL' | 'WARNING' | 'CRITICAL' | 'RECOVERY';

export interface StateMachine {
  getCurrentState(): SystemState;
  getStateHistory(limit?: number): Promise<StateTransition[]>;
  evaluateState(metrics: EnhancedSnapshot): SystemState;
  transitionTo(newState: SystemState, reason: string, metrics: EnhancedSnapshot): void;
  canTransition(from: SystemState, to: SystemState): boolean;
  getStateDuration(): number; // milliseconds in current state
  getLastTransition(): StateTransition | null;
}

let stateMachineInstance: StateMachine | null = null;

export function createStateMachine(): StateMachine {
  if (stateMachineInstance) {
    return stateMachineInstance;
  }

  const stateStore = getStateStore();
  const historyStore = getHistoryStore();
  
  let currentState: SystemState = 'NORMAL';
  let stateStartTime: Date = new Date();
  let lastTransition: StateTransition | null = null;

  // Load persisted state on initialization (async - will be loaded on first use)
  (async () => {
    const persistedState = await stateStore.loadState();
    if (persistedState) {
      currentState = persistedState.state;
      stateStartTime = persistedState.stateStartTime;
      lastTransition = persistedState.lastTransition;
    }
  })();

  const stateMachine: StateMachine = {
    getCurrentState(): SystemState {
      return currentState;
    },

  async getStateHistory(limit?: number): Promise<StateTransition[]> {
    return historyStore.getHistory(limit);
  },

    evaluateState(metrics: EnhancedSnapshot): SystemState {
      // This will be implemented in thresholds.ts
      // For now, return current state
      return currentState;
    },

    transitionTo(newState: SystemState, reason: string, metrics: EnhancedSnapshot): void {
      if (!this.canTransition(currentState, newState)) {
        throw new Error(`Invalid transition from ${currentState} to ${newState}`);
      }

      const transition: StateTransition = {
        from: currentState,
        to: newState,
        timestamp: new Date(),
        reason,
        metrics
      };

      lastTransition = transition;
      currentState = newState;
      stateStartTime = new Date();

      // Persist state
      stateStore.saveState({
        state: currentState,
        stateStartTime,
        lastTransition
      });

      // Save to history
      historyStore.addTransition(transition);
    },

    canTransition(from: SystemState, to: SystemState): boolean {
      // Valid transitions:
      // NORMAL → WARNING → CRITICAL → RECOVERY → NORMAL
      // Direct transitions (NORMAL → CRITICAL) allowed if thresholds breached
      // RECOVERY can only go to NORMAL after stability period

      if (from === to) {
        return true; // Stay in same state
      }

      // Direct transitions allowed
      if (from === 'NORMAL' && to === 'CRITICAL') {
        return true;
      }
      if (from === 'WARNING' && to === 'CRITICAL') {
        return true;
      }
      if (from === 'CRITICAL' && to === 'RECOVERY') {
        return true;
      }
      if (from === 'RECOVERY' && to === 'NORMAL') {
        return true;
      }
      if (from === 'NORMAL' && to === 'WARNING') {
        return true;
      }

      // Reverse transitions (downgrades) allowed if conditions improve
      if (from === 'CRITICAL' && to === 'WARNING') {
        return true;
      }
      if (from === 'WARNING' && to === 'NORMAL') {
        return true;
      }

      return false;
    },

    getStateDuration(): number {
      return Date.now() - stateStartTime.getTime();
    },

    getLastTransition(): StateTransition | null {
      return lastTransition;
    }
  };

  stateMachineInstance = stateMachine;
  return stateMachine;
}

export function getStateMachine(): StateMachine {
  if (!stateMachineInstance) {
    return createStateMachine();
  }
  return stateMachineInstance;
}

