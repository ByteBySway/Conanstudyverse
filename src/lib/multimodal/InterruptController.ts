export interface InterruptEvent {
  epoch: number;
  reason: 'user_barge_in' | 'user_steer' | 'user_stop' | 'server_interrupt' | 'manual';
  steerText?: string;
  ts: number;
}

type InterruptListener = (event: InterruptEvent) => void;

/**
 * InterruptController coordinates instant mid-stream cancellation and steering.
 * Every asynchronous turn, audio chunk, and annotation carries a monotonic epoch token;
 * calling interrupt() or steer() bumps the epoch so obsolete speech and actions
 * are dropped cleanly while preserving active conversation and screen context.
 */
export class InterruptController {
  private epoch = 0;
  private lastInterruptAt = 0;
  private preservedSteerHistory: string[] = [];
  private listeners = new Set<InterruptListener>();

  getEpoch(): number {
    return this.epoch;
  }

  isEpochActive(token: number): boolean {
    return token === this.epoch;
  }

  getLastInterruptAt(): number {
    return this.lastInterruptAt;
  }

  getSteerHistory(): string[] {
    return [...this.preservedSteerHistory];
  }

  subscribe(listener: InterruptListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  interrupt(
    reason: InterruptEvent['reason'] = 'manual',
    steerText?: string,
  ): InterruptEvent {
    this.epoch += 1;
    this.lastInterruptAt = Date.now();
    const cleanSteer = steerText?.trim() ? steerText.trim().slice(0, 600) : undefined;
    if (cleanSteer) {
      this.preservedSteerHistory.push(cleanSteer);
      if (this.preservedSteerHistory.length > 8) {
        this.preservedSteerHistory.shift();
      }
    }

    const event: InterruptEvent = {
      epoch: this.epoch,
      reason,
      steerText: cleanSteer,
      ts: this.lastInterruptAt,
    };

    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // isolate subscriber errors
      }
    }
    return event;
  }

  steer(instruction: string): InterruptEvent {
    return this.interrupt('user_steer', instruction);
  }

  reset(): void {
    this.epoch = 0;
    this.lastInterruptAt = 0;
    this.preservedSteerHistory = [];
  }
}
