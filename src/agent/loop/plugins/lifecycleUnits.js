import { LifecycleUnitEvents as SharedLifecycleUnitEvents, } from "../../lifecycle/lifecycleUnits.js";
export class LifecycleUnitEvents extends SharedLifecycleUnitEvents {
    constructor() { super("[agent-loop:unit-observer]"); }
}
