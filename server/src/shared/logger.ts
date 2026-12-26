export const logger = {
    info(message: string, meta?: Record<string, unknown>) {
        if (process.env.NODE_ENV === 'test') return;
        console.log(JSON.stringify({ level: 'info', time: new Date().toISOString(), message, ...meta }));
    },
    warn(message: string, meta?: Record<string, unknown>) {
        if (process.env.NODE_ENV === 'test') return;
        console.warn(JSON.stringify({ level: 'warn', time: new Date().toISOString(), message, ...meta }));
    },
    error(message: string, meta?: Record<string, unknown>) {
        if (process.env.NODE_ENV === 'test') return;
        console.error(JSON.stringify({ level: 'error', time: new Date().toISOString(), message, ...meta }));
    },
};
