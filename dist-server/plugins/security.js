import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
async function securityPluginImpl(app, options) {
    const { env } = options;
    // Strict exact-match origin allowlist loaded solely from validated environment variables.
    const allowedOrigins = new Set([
        env.CORS_ADMIN_ORIGIN,
        env.CORS_PUBLIC_ORIGIN,
    ]);
    await app.register(helmet, {
        global: true,
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'none'"],
                baseUri: ["'none'"],
                formAction: ["'none'"],
                frameAncestors: ["'none'"],
            },
        },
        frameguard: { action: 'deny' },
        noSniff: true,
        referrerPolicy: { policy: 'no-referrer' },
        crossOriginResourcePolicy: { policy: 'same-site' },
        hsts: env.NODE_ENV === 'production'
            ? {
                maxAge: 31536000,
                includeSubDomains: true,
            }
            : false,
    });
    await app.register(cors, {
        origin(origin, callback) {
            // Non-browser / same-origin requests without an Origin header do not receive ACAO.
            if (!origin) {
                callback(null, false);
                return;
            }
            if (allowedOrigins.has(origin)) {
                callback(null, origin);
                return;
            }
            // Untrusted origins are denied CORS headers without leaking allowlist contents.
            callback(null, false);
        },
        // Safe only because origin validation above strictly rejects wildcards and unknown origins.
        credentials: true,
        // Restricted strictly to HTTP methods required by A1.1–A1.5 health, auth, and admin management endpoints.
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'HEAD', 'OPTIONS'],
        // Restricted strictly to headers required by A1.1–A1.5 (including CSRF token header).
        allowedHeaders: ['Content-Type', 'Accept', 'X-Request-Id', 'X-CSRF-Token'],
        exposedHeaders: ['X-Request-Id'],
        maxAge: 600,
        strictPreflight: true,
    });
}
// Apply security headers and CORS across all routes in the root Fastify scope.
securityPluginImpl[Symbol.for('skip-override')] = true;
export const securityPlugin = securityPluginImpl;
//# sourceMappingURL=security.js.map