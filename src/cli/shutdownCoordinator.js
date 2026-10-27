export function createShutdownAndExit(stop, exit) {
    let requestedExitCode = 0;
    let shutdownPromise;
    return (exitCode) => {
        requestedExitCode = Math.max(requestedExitCode, exitCode);
        if (!shutdownPromise) {
            shutdownPromise = stop().finally(() => {
                exit(requestedExitCode);
            });
        }
        return shutdownPromise;
    };
}
