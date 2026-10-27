export function proceed(frame) {
    return { type: "proceed", messages: frame.messages, finalMessage: frame.finalMessage };
}
