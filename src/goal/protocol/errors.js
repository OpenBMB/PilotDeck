export class GoalConflictError extends Error {
    expectedRevision;
    actualRevision;
    constructor(message, expectedRevision, actualRevision) {
        super(message);
        this.expectedRevision = expectedRevision;
        this.actualRevision = actualRevision;
        this.name = "GoalConflictError";
    }
}
