export interface HeapWrapper<T> {
    key: number;
    timestamp: number;
    value: T;
}
export interface MinHeapSaveState<T> {
    /** Value of the internal insertion counter */
    timestamp: number;
    /** Raw heap contents, preserving the order used by the heap */
    heap: HeapWrapper<T>[];
}
export declare class MinHeap<T> {
    private heap;
    private timestamp;
    constructor();
    lessThan(a: HeapWrapper<T>, b: HeapWrapper<T>): boolean;
    shift(v: number): void;
    len(): number;
    push(value: T, key: number): void;
    pop(): HeapWrapper<T>;
    find(v: T): HeapWrapper<T> | null;
    remove(v: T): boolean;
    private parentNode;
    private leftChildNode;
    private rightChildNode;
    private existNode;
    private swap;
    private minNode;
    private updateUp;
    private updateDown;
    debugPrint(): void;
    /**
     * Export the raw heap state. Callers are responsible for making the
     * contained values serializable.
     */
    getState(): MinHeapSaveState<T>;
    /**
     * Restore a state previously returned by getState. The heap layout is
     * restored verbatim, so entries with equal keys keep their previous order.
     */
    setState(state: MinHeapSaveState<T>): this;
}
