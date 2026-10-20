import type { RuntimeObservationSink, RuntimeRecord } from "./RuntimeObservation.js";

export interface ObservationGap {
  readonly producerId: string;
  readonly from: number;
  readonly through: number;
  readonly reason: "overflow" | "transport";
}

/** Replays retained records with their original identity, independently of business replay. */
export class ObservationBuffer implements RuntimeObservationSink {
  private readonly records: RuntimeRecord[] = [];
  private readonly gaps: ObservationGap[] = [];
  private historyLost = false;

  constructor(private readonly capacity = 512) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error("Observation capacity must be positive");
  }

  emit(record: RuntimeRecord): void {
    this.records.push(structuredClone(record));
    if (this.records.length <= this.capacity) return;
    const lost = this.records.shift()!;
    const previous = this.gaps.at(-1);
    if (previous?.producerId === lost.producerId && previous.through + 1 === lost.producerSequence) {
      this.gaps[this.gaps.length - 1] = { ...previous, through: lost.producerSequence };
    } else this.gaps.push({ producerId: lost.producerId, from: lost.producerSequence, through: lost.producerSequence, reason: "overflow" });
    // Alternating producers must not create an unbounded gap list either.
    if (this.gaps.length > this.capacity) {
      this.gaps.shift();
      this.historyLost = true;
    }
  }

  async deliver(record: RuntimeRecord): Promise<void> {
    if (this.records.length >= this.capacity) {
      throw Object.assign(new Error("Observation buffer capacity exceeded."), {
        code: "OBSERVATION_BUFFER_CAPACITY_EXCEEDED",
      });
    }
    this.records.push(structuredClone(record));
  }

  snapshot(): { records: RuntimeRecord[]; gaps: ObservationGap[]; historyLost: boolean } {
    return structuredClone({ records: this.records, gaps: this.gaps, historyLost: this.historyLost });
  }
}
