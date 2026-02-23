const rateLimitMap = new Map<string, { count: number; timestamp: number }>();

const WINDOW_MS = 60 * 1000; // 60 seconds
const MAX_REQUESTS = 20;

export function rateLimit(ip: string): { success: boolean } {
    const now = Date.now();
    const entry = rateLimitMap.get(ip);

    if (!entry || now - entry.timestamp > WINDOW_MS) {
        rateLimitMap.set(ip, { count: 1, timestamp: now });
        return { success: true };
    }

    if (entry.count >= MAX_REQUESTS) {
        return { success: false };
    }

    entry.count++;
    return { success: true };
}

// Cleanup stale entries every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [key, value] of rateLimitMap.entries()) {
        if (now - value.timestamp > WINDOW_MS) {
            rateLimitMap.delete(key);
        }
    }
}, 5 * 60 * 1000);
