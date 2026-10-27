/** Native headless provider for benchmark and non-interactive profiles. */
export function createDeterministicElicitationAnswerer() {
    return {
        async answer(request) {
            const answers = {};
            for (const question of request.questions) {
                if (question.options.length > 0) {
                    answers[question.question] = question.multiSelect
                        ? [question.options[0].label]
                        : question.options[0].label;
                }
                else {
                    answers[question.question] = "yes";
                }
            }
            return { type: "answered", answers };
        },
    };
}
