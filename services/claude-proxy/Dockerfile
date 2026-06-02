FROM node:22-slim@sha256:7af03b14a13c8cdd38e45058fd957bf00a72bbe17feac43b1c15a689c029c732

RUN npm install -g --save-exact claude-max-api-proxy@1.0.0 @anthropic-ai/claude-code@2.1.160

# Claude CLI refuses --print as root; create a non-root user
RUN groupadd -r claude && useradd -r -g claude -m -d /home/claude claude

COPY entrypoint.mjs /app/entrypoint.mjs

EXPOSE 3456

USER claude

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "process.exit(0)" || exit 1

CMD ["node", "/app/entrypoint.mjs"]
