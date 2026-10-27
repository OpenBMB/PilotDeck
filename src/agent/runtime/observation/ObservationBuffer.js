/** Replays retained records with their original identity, independently of business replay. */
export class ObservationBuffer {
    capacity;
    records = [];
    gaps = [];
    historyLost = false;
    constructor(capacity = 512) {
        this.capacity = capacity;
        if (!Number.isSafeInteger(capacity) || capacity < 1)
            throw new Error("Observation capacity must be positive");
    }
    emit(record) {
        this.records.push(structuredClone(record));
        if (this.records.length <= this.capacity)
            return;
        const lost = this.records.shift();
        const previous = this.gaps.at(-1);
        if (previous?.producerId === lost.producerId && previous.through + 1 === lost.producerSequence) {
            this.gaps[this.gaps.length - 1] = { ...previous, through: lost.producerSequence };
        }
        else
            this.gaps.push({ producerId: lost.producerId, from: lost.producerSequence, through: lost.producerSequence, reason: "overflow" });
        // Alternating producers must not create an unbounded gap list either.
        if (this.gaps.length > this.capacity) {
            this.gaps.shift();
            this.historyLost = true;
        }
    }
    async deliver(record) {
        if (this.records.length >= this.capacity) {
            throw Object.assign(new Error("Observation buffer capacity exceeded."), {
                code: "OBSERVATION_BUFFER_CAPACITY_EXCEEDED",
            });
        }
        this.records.push(structuredClone(record));
    }
    snapshot() {
        return structuredClone({ records: this.records, gaps: this.gaps, historyLost: this.historyLost });
    }
}
